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
  loadFriendId();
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
  if (window.syncProfileName) window.syncProfileName(name);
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

// ===== デイリーミッション =====
// 並び: 一番上に「全部達成ボーナス」、その下に6つ。ログインの報酬(いまのログインボーナス)は、これまでどおり1日1回

const LOGIN_BONUS_GEMS = 500;

// 日付は日本時間(0時でリセット)。バトル側・サーバー側の記録と同じ基準にそろえる
function todayString() {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

const DAILY_MISSIONS = [
  { id: 'bonus',  name: '全部達成ボーナス',   desc: '下の6つのミッションを、すべて達成する。', reward: 500, bonus: true },
  { id: 'login',  name: 'ログイン',           desc: '今日のログインボーナスを受け取る。',      reward: LOGIN_BONUS_GEMS, goal: 1 },
  { id: 'play',   name: 'CPU戦を遊ぶ',        desc: 'CPU戦を1回遊ぶ(勝っても負けても)。',     reward: 100, goal: 1 },
  { id: 'win',    name: 'CPU戦に勝つ',        desc: 'CPU戦に1回勝つ。',                         reward: 100, goal: 1 },
  { id: 'summon', name: 'ユニットを召喚',     desc: 'ユニットを合計10体召喚する。',             reward: 100, goal: 10 },
  { id: 'cast',   name: 'スペル・サポート',   desc: 'スペルかサポートを合計5回使う。',          reward: 100, goal: 5 },
  { id: 'open',   name: 'パック・ボックスを開ける', desc: 'パックかボックスを、1つ開ける。',     reward: 100, goal: 1 }
];

let missionBusy = false;

// 受け取れるミッションが1つでもあれば、ロビーの「ミッション」ボタンに赤い丸を出す
function updateMissionBadge(data) {
  const any = !!data && DAILY_MISSIONS.some(m => { const st = missionState(m, data); return st.achieved && !st.claimed; });
  setBadge('ミッション', any);
}
async function refreshMissionBadge() {
  if (!window.firebaseAuthReady || !window.currentUserId || !window.getDailyMissions) return;
  updateMissionBadge(await window.getDailyMissions());
}

function missionState(m, data) {
  if (m.bonus) {
    const subs = DAILY_MISSIONS.filter(x => !x.bonus);
    const doneCount = subs.filter(x => x.id === 'login' ? true : (data.progress[x.id] || 0) >= x.goal).length;   // ログインは、ロビーにいる時点で達成
    return { now: doneCount, goal: subs.length, achieved: doneCount >= subs.length, claimed: !!data.claimed.bonus };
  }
  if (m.id === 'login') return { now: 1, goal: 1, achieved: true, claimed: !!data.claimed.login };
  const now = Math.min(data.progress[m.id] || 0, m.goal);
  return { now, goal: m.goal, achieved: now >= m.goal, claimed: !!data.claimed[m.id] };
}

function missionRow(m, st) {
  const row = document.createElement('div');
  row.className = 'mission-item' + (m.bonus ? ' mission-bonus' : '');
  const info = document.createElement('div');
  info.className = 'mission-info';
  const name = document.createElement('div');
  name.className = 'mission-name';
  name.textContent = m.name;
  const desc = document.createElement('div');
  desc.className = 'mission-desc';
  desc.textContent = m.desc;
  const prog = document.createElement('div');
  prog.className = 'mission-progress';
  prog.textContent = st.now + ' / ' + st.goal;
  info.append(name, desc, prog);
  const reward = document.createElement('div');
  reward.className = 'mission-reward';
  const gem = document.createElement('img');
  gem.className = 'mission-gem-icon';
  gem.src = 'images/gem.png';
  gem.alt = '夢晶石';
  reward.append(gem, document.createTextNode(String(m.reward)));
  const btn = document.createElement('button');
  btn.className = 'mission-claim';
  btn.type = 'button';
  btn.textContent = st.claimed ? '受取済み' : st.achieved ? '受取' : '未達成';
  btn.disabled = st.claimed || !st.achieved;
  btn.addEventListener('click', () => claimMission(m));
  row.append(info, reward, btn);
  return row;
}

async function renderMissions() {
  const list = $('missionList');
  const message = $('missionMessage');
  if (!window.firebaseAuthReady || !window.currentUserId) {
    list.textContent = '';
    message.textContent = 'ログイン処理中です。少し待ってください。';
    return;
  }
  const data = await window.getDailyMissions();
  if (!data) {
    list.textContent = '';
    message.textContent = 'ミッションを読み込めませんでした。もう一度開いてください。';
    return;
  }
  list.textContent = '';
  DAILY_MISSIONS.forEach(m => list.appendChild(missionRow(m, missionState(m, data))));
  updateMissionBadge(data);
}

async function claimMission(m) {
  const message = $('missionMessage');
  if (missionBusy) return;
  if (!window.firebaseAuthReady || !window.currentUserId) {
    message.textContent = 'ログイン処理中です。少し待ってください。';
    return;
  }
  missionBusy = true;
  message.textContent = '';
  try {
    let result;
    if (m.id === 'login') {   // ログインボーナスは、これまでどおりの受取(1日1回)
      const lastClaimed = await window.getLoginBonusLastDate() || '';
      if (lastClaimed === todayString()) result = 'already';
      else if ((await window.addGems(LOGIN_BONUS_GEMS)) === null) result = null;
      else { await window.setLoginBonusDate(todayString()); result = 'given'; }
    } else {
      result = await window.claimDailyMission(m.id);
    }
    message.textContent = result === 'given' ? '夢晶石を' + m.reward + '個受け取りました！'
      : result === 'already' ? '本日は既に受け取っています。'
      : result === 'notyet' ? 'まだ達成していません。'
      : '受け取りに失敗しました。もう一度お試しください。';
  } finally {
    missionBusy = false;
    await renderMissions();
  }
}

const MATCH_BUTTONS = ['ルームマッチ', 'CPU戦']; // 52枚そろった現在の編成が必要

document.querySelectorAll('[data-placeholder]').forEach(button => {
  button.addEventListener('click', async () => {
    if (button.dataset.placeholder === 'フレンド') {
      selectFriendTab('list');
      $('friendScreen').classList.remove('hidden');
      return;
    }
    if (button.dataset.placeholder === 'チュートリアル') {
      openTutorialIntro();
      return;
    }
    if (button.dataset.placeholder === 'メール') {
      $('mailScreen').classList.remove('hidden');
      showMailView('inbox');
      return;
    }
    if (MATCH_BUTTONS.includes(button.dataset.placeholder)) {
      const check = await checkCurrentDeckReady();
      if (!check.ok) {
        $('welcome').textContent = check.message;
        return;
      }
    }
    if (button.dataset.placeholder === 'CPU戦') {
      openCpuScreen();
      return;
    }
    if (button.dataset.placeholder === 'ルームマッチ') {
      openRoomScreen();
    } else if (button.dataset.placeholder === '図鑑') {
      openZukan();
    } else if (button.dataset.placeholder === 'ショップ') {
      openShop();
    } else if (button.dataset.placeholder === 'バッグ') {
      openBag();
    } else if (button.dataset.placeholder === '現在の編成') {
      openCurrentDeck();
    } else if (button.dataset.placeholder === '鍛冶屋') {
      openSmith();
    } else if (button.dataset.placeholder === 'ミッション') {
      $('missionScreen').classList.remove('hidden');
      renderMissions();
    } else {
      $('welcome').textContent = button.dataset.placeholder + '画面はこれから実装します。';
    }
  });
});

// フレンド画面: 「フレンド」(一覧)と「フレンド追加」の2つの欄
function selectFriendTab(tab) {
  document.querySelectorAll('[data-friend-tab]').forEach(b => {
    const on = b.dataset.friendTab === tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on);
  });
  $('friendPanelList').classList.toggle('hidden', tab !== 'list');
  $('friendPanelAdd').classList.toggle('hidden', tab !== 'add');
  if (tab === 'add') renderFriendRequests();
  else renderFriendList();
}
function friendRow(name, buttons) {
  const row = document.createElement('div');
  row.className = 'friend-row';
  const n = document.createElement('span');
  n.className = 'friend-row-name';
  n.textContent = name;
  row.appendChild(n);
  buttons.forEach(([label, cls, fn]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'friend-row-btn ' + cls;
    b.textContent = label;
    b.addEventListener('click', () => fn(b));
    row.appendChild(b);
  });
  return row;
}
function setFriendNote(box, text) {
  box.innerHTML = '';
  const p = document.createElement('p');
  p.className = 'mail-empty';
  p.textContent = text;
  box.appendChild(p);
}
async function renderFriendList() {
  const box = $('friendPanelList');
  const list = window.getFriends ? await window.getFriends() : null;
  if (list === null) return setFriendNote(box, 'フレンドを取得できませんでした。');
  if (!list.length) return setFriendNote(box, 'フレンドはいません。');
  box.innerHTML = '';
  const gifted = new Set((window.getGiftedToday ? await window.getGiftedToday() : null) || []);
  list.forEach(f => {
    const row = friendRow(f.name, []);
    // 夢晶石ボタン: デイリープレゼント(同じフレンドへは1日1回)
    const gift = document.createElement('button');
    gift.type = 'button';
    gift.className = 'friend-row-btn friend-icon-btn';
    gift.appendChild(mailGemIcon());
    gift.title = 'デイリープレゼントを送る(100夢晶石)';
    const markSent = () => { gift.disabled = true; gift.title = '今日はもう送りました'; };
    if (gifted.has(f.uid)) markSent();
    gift.addEventListener('click', async () => {
      gift.disabled = true;
      const res = await window.sendDailyPresent(f.uid);
      if (res.ok) { markSent(); noticeDialog(f.name + ' に、デイリープレゼント(100夢晶石)を送りました。'); }
      else { gift.disabled = false; noticeDialog(res.reason); }
    });
    // 「⋯」ボタン: フレンドから削除
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'friend-row-btn friend-icon-btn';
    more.textContent = '⋯';
    more.title = 'メニュー';
    more.addEventListener('click', async () => {
      const pick = await choiceDialog('「' + f.name + '」', [{ label: 'フレンドから削除', sub: '相手の一覧からも消えます' }]);
      if (pick !== 0) return;
      if (!(await askDialog('「' + f.name + '」をフレンドから削除しますか?', '削除する', 'やめる'))) return;
      if (await window.removeFriend(f.uid)) renderFriendList(); else noticeDialog('削除できませんでした。');
    });
    row.append(gift, more);
    box.appendChild(row);
  });
}
async function renderFriendRequests() {
  const box = $('friendRequests');
  const list = window.getFriendRequests ? await window.getFriendRequests() : null;
  if (list === null) return setFriendNote(box, 'フレンド申請を取得できませんでした。');
  if (!list.length) return setFriendNote(box, 'フレンド申請はありません。');
  box.innerHTML = '';
  list.forEach(r => {
    const answer = async (ok) => {
      const done = await window.respondFriendRequest(r.uid, ok);
      if (done) renderFriendRequests(); else setFriendNote(box, '処理できませんでした。');
    };
    box.appendChild(friendRow(r.name, [['承認', 'ok', () => answer(true)], ['拒否', 'ng', () => answer(false)]]));
  });
}
let friendSearchSeq = 0;
async function runFriendSearch() {
  const box = $('friendResults');
  const q = $('friendSearch').value.trim();
  const seq = ++friendSearchSeq;
  if (!q) { box.innerHTML = ''; return; }
  const list = window.searchPlayers ? await window.searchPlayers(q) : null;
  if (seq !== friendSearchSeq) return;
  if (list === null) return setFriendNote(box, '検索できませんでした。');
  if (!list.length) return setFriendNote(box, '見つかりませんでした。');
  box.innerHTML = '';
  list.forEach(p => {
    const btn = p.requested ? [['申請済み', 'done', () => {}]] : [['申請', 'ok', async (b) => {
      b.disabled = true;
      const ok = await window.sendFriendRequest(p.uid);
      b.textContent = ok ? '申請済み' : '失敗';
      b.disabled = ok;
    }]];
    const row = friendRow(p.name, btn);
    if (p.requested) row.querySelector('button').disabled = true;
    box.appendChild(row);
  });
}
$('friendSearch').addEventListener('keydown', e => { if (e.key === 'Enter') runFriendSearch(); });
$('friendSearch').addEventListener('input', () => {
  clearTimeout(runFriendSearch.t);
  runFriendSearch.t = setTimeout(runFriendSearch, 400);
});

// マイページのフレンドID(コピー・再生成)
async function loadFriendId() {
  $('friendIdValue').textContent = '----';
  $('regenFriendId').disabled = true;
  const info = window.ensureFriendId ? await window.ensureFriendId() : null;
  if (!info) { $('friendIdHelp').textContent = 'フレンドIDを取得できませんでした。'; return; }
  $('friendIdValue').textContent = info.friendId;
  $('regenFriendId').disabled = !info.canRegen;
  $('friendIdHelp').textContent = info.canRegen ? '再生成は1日1回までです。' : '再生成は1日1回までです(今日はもう再生成しました)。';
}
$('copyFriendId').addEventListener('click', async () => {
  const id = $('friendIdValue').textContent;
  if (!/^[A-Z0-9]{8}$/.test(id)) return;
  try { await navigator.clipboard.writeText(id); $('friendIdHelp').textContent = 'コピーしました。'; }
  catch (e) { $('friendIdHelp').textContent = 'コピーできませんでした。IDを選んでコピーしてください。'; }
});
$('regenFriendId').addEventListener('click', async () => {
  const ok = await askDialog('フレンドIDを再生成しますか?\n古いIDは使えなくなり、今日はもう再生成できません。', '再生成する', 'やめる');
  if (!ok) return;
  const res = await window.regenerateFriendId();
  if (res.ok) { $('friendIdValue').textContent = res.friendId; $('regenFriendId').disabled = true; $('friendIdHelp').textContent = '再生成しました。今日はもう再生成できません。'; }
  else $('friendIdHelp').textContent = res.reason;
});
document.querySelectorAll('[data-friend-tab]').forEach(b => b.addEventListener('click', () => selectFriendTab(b.dataset.friendTab)));
$('closeFriend').addEventListener('click', () => $('friendScreen').classList.add('hidden'));
$('closeMail').addEventListener('click', () => $('mailScreen').classList.add('hidden'));
// ===== メール =====
let mailAttach = { items: {}, gems: 0 };   // 作成中のメールの添付
let openedMail = null;
function itemName(id) { const it = SHOP_ITEMS.find(i => i.id === id) || SLEEVES.find(i => i.id === id); const pk = /^(pack|box)_(\d+)$/.exec(id); return it ? it.name : pk ? '第' + pk[2] + '弾 ' + (pk[1] === 'box' ? 'ボックス' : 'パック') : id; }
function mailGemIcon() {
  const g = document.createElement('img');
  g.className = 'mail-gem-icon';
  g.src = 'images/gem.png';
  g.alt = '';
  return g;
}
function attachLines(items, gems) {
  const lines = Object.keys(items || {}).map(id => itemName(id) + ' ×' + items[id]);
  if (gems) lines.unshift('夢晶石 ×' + gems);   // 夢晶石は、いつも一番上
  return lines;
}
function fillAttachList(box, items, gems, emptyText) {
  box.innerHTML = '';
  const lines = attachLines(items, gems);
  if (!lines.length) { const p = document.createElement('p'); p.className = 'mail-attach-none'; p.textContent = emptyText; box.appendChild(p); return; }
  lines.forEach(t => {
    const d = document.createElement('div');
    d.className = 'mail-attach-item';
    if (t.startsWith('夢晶石 ×')) d.appendChild(mailGemIcon());
    d.appendChild(document.createTextNode(t));
    box.appendChild(d);
  });
}
function showMailView(view) {
  $('mailInbox').classList.toggle('hidden', view !== 'inbox');
  $('mailDetail').classList.toggle('hidden', view !== 'detail');
  $('mailCompose').classList.toggle('hidden', view !== 'compose');
  $('mailAdd').classList.toggle('hidden', view !== 'inbox');
  $('mailAttach').classList.toggle('hidden', view !== 'compose');
  $('mailTitle').textContent = view === 'compose' ? 'メール作成' : 'メール';
  $('mailMessage').textContent = '';
  if (view === 'inbox') renderMailList();
}
async function renderMailList() {
  const list = window.getMails ? await window.getMails() : null;
  const box = $('mailList');
  box.innerHTML = '';
  if (list === null) { $('mailEmpty').textContent = 'メールを取得できませんでした。'; $('mailEmpty').classList.remove('hidden'); return; }
  $('mailEmpty').textContent = 'メールはありません。';
  $('mailEmpty').classList.toggle('hidden', list.length > 0);
  list.forEach(m => {
    const hasAttach = Object.keys(m.items).length || m.gems;
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'mail-row' + (m.read ? '' : ' unread');
    const subj = document.createElement('span');
    subj.className = 'mail-row-subject';
    subj.textContent = (hasAttach && !m.claimed ? '🎁 ' : '') + (m.subject || '(件名なし)');
    const from = document.createElement('span');
    from.className = 'mail-row-from';
    from.textContent = m.fromName || 'プレイヤー';
    row.append(subj, from);
    row.addEventListener('click', () => openMailDetail(m));
    box.appendChild(row);
  });
}
function openMailDetail(m) {
  openedMail = m;
  if (!m.read && window.markMailRead) { m.read = true; window.markMailRead(m.id); }
  showMailView('detail');
  $('mailDetailSubject').textContent = m.subject || '(件名なし)';
  $('mailDetailFrom').textContent = '差出人: ' + (m.fromName || 'プレイヤー');
  $('mailDetailBody').textContent = m.body || '';
  const hasAttach = Object.keys(m.items).length || m.gems;
  fillAttachList($('mailDetailAttach'), m.items, m.gems, '');
  $('mailDetailAttach').classList.toggle('hidden', !hasAttach);
  $('mailClaim').classList.toggle('hidden', !hasAttach);
  $('mailClaim').disabled = !!m.claimed;
  $('mailClaim').textContent = m.claimed ? '受け取り済み' : '受け取る';
}
$('mailClaim').addEventListener('click', async () => {
  const m = openedMail;
  if (!m || m.claimed) return;
  $('mailClaim').disabled = true;
  const res = await window.claimMail(m.id);
  if (res.ok) { m.claimed = true; $('mailClaim').textContent = '受け取り済み'; $('mailMessage').textContent = '受け取りました。バッグと夢晶石に入っています。'; }
  else { $('mailMessage').textContent = res.reason; $('mailClaim').disabled = false; }
});
$('mailDelete').addEventListener('click', async () => {
  const m = openedMail;
  if (!m) return;
  const hasAttach = Object.keys(m.items).length || m.gems;
  if (hasAttach && !m.claimed && !(await askDialog('まだ受け取っていない添付があります。削除すると受け取れません。削除しますか?', '削除する', 'やめる'))) return;
  if (await window.deleteMail(m.id)) showMailView('inbox');
  else $('mailMessage').textContent = '削除できませんでした。';
});
$('mailBack').addEventListener('click', () => showMailView('inbox'));
$('mailAdd').addEventListener('click', async () => {
  mailAttach = { items: {}, gems: 0 };
  $('mailSubject').value = '';
  $('mailBody').value = '';
  fillAttachList($('mailAttachSummary'), {}, 0, '添付なし(右上の＋で選べます)');
  const friends = window.getFriends ? await window.getFriends() : null;
  const sel = $('mailTo');
  sel.innerHTML = '';
  (friends || []).forEach(f => { const o = document.createElement('option'); o.value = f.uid; o.textContent = f.name; sel.appendChild(o); });
  showMailView('compose');
  if (friends === null) $('mailMessage').textContent = 'フレンドを取得できませんでした。';
  else if (!friends.length) $('mailMessage').textContent = 'メールを送れるのはフレンドだけです。先にフレンドを追加してください。';
});
$('mailCancel').addEventListener('click', () => showMailView('inbox'));
$('mailSend').addEventListener('click', async () => {
  const to = $('mailTo').value;
  if (!to) { $('mailMessage').textContent = '送り先(To)を選んでください。'; return; }
  const subject = $('mailSubject').value.trim();
  const body = $('mailBody').value.trim();
  if (!subject && !body && !Object.keys(mailAttach.items).length && !mailAttach.gems) { $('mailMessage').textContent = '件名・本文・添付のどれかを入力してください。'; return; }
  const lines = attachLines(mailAttach.items, mailAttach.gems);
  const ok = await askDialog('「' + $('mailTo').selectedOptions[0].textContent + '」にメールを送ります。' + (lines.length ? '\n添付: ' + lines.join('、') + '\n(送ると手元から減ります)' : ''), '送る', 'やめる');
  if (!ok) return;
  $('mailSend').disabled = true;
  const res = await window.sendMail({ to, subject, body, items: mailAttach.items, gems: mailAttach.gems });
  $('mailSend').disabled = false;
  if (res.ok) { showMailView('inbox'); $('mailMessage').textContent = '送信しました。'; }
  else $('mailMessage').textContent = res.reason;
});
// 添付を選ぶ窓
$('mailAttach').addEventListener('click', async () => {
  const bag = window.getBagItems ? await window.getBagItems() : null;
  const gemsNow = parseInt(document.querySelector('.gem-count')?.textContent, 10) || 0;
  const box = $('attachRows');
  box.innerHTML = '';
  const draft = { items: { ...mailAttach.items }, gems: mailAttach.gems };
  const addRow = (label, max, get, set) => {
    const row = document.createElement('div');
    row.className = 'attach-row';
    const name = document.createElement('span');
    name.className = 'attach-name';
    if (label === '夢晶石') name.appendChild(mailGemIcon());
    name.appendChild(document.createTextNode(label + '(所持 ' + max + ')'));
    const minus = document.createElement('button'); minus.type = 'button'; minus.className = 'qty-btn'; minus.textContent = '−';
    const input = document.createElement('input'); input.type = 'number'; input.className = 'attach-qty'; input.min = 0; input.max = max;
    const plus = document.createElement('button'); plus.type = 'button'; plus.className = 'qty-btn'; plus.textContent = '＋';
    const apply = (v) => { v = Math.max(0, Math.min(max, Math.floor(Number(v) || 0))); set(v); input.value = v; };
    input.value = get();
    minus.addEventListener('click', () => apply(get() - 1));
    plus.addEventListener('click', () => apply(get() + 1));
    input.addEventListener('change', () => apply(input.value));
    row.append(name, minus, input, plus);
    box.appendChild(row);
  };
  addRow('夢晶石', gemsNow, () => draft.gems, v => { draft.gems = v; });
  Object.keys(bag || {}).forEach(id => addRow(itemName(id), bag[id], () => draft.items[id] || 0, v => { if (v) draft.items[id] = v; else delete draft.items[id]; }));
  $('attachOk').onclick = () => {
    mailAttach = draft;
    fillAttachList($('mailAttachSummary'), draft.items, draft.gems, '添付なし(右上の＋で選べます)');
    $('attachPicker').classList.add('hidden');
  };
  $('attachPicker').classList.remove('hidden');
});
$('attachCancel').addEventListener('click', () => $('attachPicker').classList.add('hidden'));
$('closeMission').addEventListener('click', () => {
  $('missionScreen').classList.add('hidden');
});


document.querySelector('[data-placeholder="編成"]').addEventListener('click', () => {
  $('mainMenu').classList.add('hidden');
  $('deckScreen').classList.remove('hidden');
  renderDeckScreen();
});

// ===== 編成の一覧(好きなだけ作れる。多いときはスクロール) =====
let deckList = [];   // [{ id, name }]
async function loadDeckList() {
  const list = window.getDeckList ? await window.getDeckList() : null;
  if (list) deckList = list;
}
const deckName = (id) => { const d = deckList.find(x => x.id === String(id)); return d ? d.name : 'デッキ' + id; };

async function renderDeckScreen() {
  await loadDeckList();
  const box = $('deckListBox');
  box.textContent = '';
  deckList.forEach(deck => {
    const item = document.createElement('div');
    item.className = 'deck-item';
    const cover = document.createElement('div');
    cover.className = 'deck-cover';
    cover.dataset.cover = deck.id;
    cover.textContent = deck.name;
    const name = document.createElement('div');
    name.className = 'deck-name';
    name.textContent = deck.name;
    const buttons = document.createElement('div');
    buttons.className = 'deck-buttons';
    const edit = document.createElement('button');
    edit.className = 'deck-edit-btn';
    edit.textContent = '編集';
    edit.addEventListener('click', () => openDeckEditor(deck.id));
    const settings = document.createElement('button');
    settings.textContent = '設定';
    settings.addEventListener('click', () => openDeckSettings(deck.id));
    buttons.append(edit, settings);
    item.append(cover, name, buttons);
    box.appendChild(item);
    setupDeckReorder(item, deck);
  });
  updateDeckCovers();
}

// 編成の並び順を、ドラッグして入れ替える(ボタン以外をつかんで、上下に動かす。離した位置に入る)。並びは保存される
function setupDeckReorder(item, deck) {
  item.style.touchAction = 'pan-y';
  item.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button')) return;
    const startY = e.clientY, box = item.parentElement;
    let dragging = false, target = deckList.indexOf(deck);
    const items = () => [...box.children];
    const move = (ev) => {
      const dy = ev.clientY - startY;
      if (!dragging && Math.abs(dy) < 8) return;
      if (!dragging) { dragging = true; item.classList.add('dragging'); try { item.setPointerCapture(e.pointerId); } catch (_) { /* 何もしない */ } }
      item.style.transform = 'translateY(' + dy + 'px)';
      const rects = items().filter(x => x !== item).map(x => x.getBoundingClientRect());
      const myMid = ev.clientY;
      let idx = 0;
      rects.forEach(r => { if (myMid > r.top + r.height / 2) idx++; });
      target = idx;
      items().forEach(x => x.classList.remove('drop-before', 'drop-after'));
      const others = items().filter(x => x !== item);
      if (others[target]) others[target].classList.add('drop-before'); else if (others.length) others[others.length - 1].classList.add('drop-after');
    };
    const up = async () => {
      item.removeEventListener('pointermove', move); item.removeEventListener('pointerup', up); item.removeEventListener('pointercancel', up);
      if (!dragging) return;
      item.classList.remove('dragging'); item.style.transform = '';
      const from = deckList.indexOf(deck);
      if (target !== from) {
        deckList.splice(from, 1);
        deckList.splice(target, 0, deck);
        if (window.saveDeckList) await window.saveDeckList(deckList);
      }
      renderDeckScreen();
    };
    item.addEventListener('pointermove', move); item.addEventListener('pointerup', up); item.addEventListener('pointercancel', up);
  });
}

// 編成の枠に、そのデッキのエーススペックを出す(エーススペックが入っていなければ、編成の名前のまま)
async function updateDeckCovers() {
  if (!window.getDeck) return;
  for (const deck of deckList) {
    const ids = await window.getDeck(deck.id);
    const cover = document.querySelector('[data-cover="' + deck.id + '"]');
    if (!cover) continue;
    const ace = Array.isArray(ids) ? CARDS.find(c => ids.includes(c.id) && c.tags.includes('type_ace')) : null;
    cover.textContent = '';
    cover.classList.toggle('has-ace', !!ace);
    applyCardArt(cover, ace, true);   // 絵があるエーススペックは、絵を表示する(なければ、元の色に戻る)
    if (ace && ace.image) { /* 絵だけを見せる */ }
    else if (ace) {
      const num = document.createElement('div');
      num.className = 'cover-num';
      num.textContent = ace.number;
      const name = document.createElement('div');
      name.className = 'cover-name';
      name.textContent = ace.name;
      cover.append(num, name);
    } else {
      cover.textContent = deck.name;
    }
  }
}

// 追加: 新しい編成を、いちばん下に作る
$('addDeck').addEventListener('click', async () => {
  const id = String(deckList.reduce((m, d) => Math.max(m, Number(d.id) || 0), 0) + 1);
  const saved = await window.saveDeckList(deckList.concat([{ id, name: 'デッキ' + id }]));
  if (!saved) { await noticeDialog('編成を追加できませんでした。もう一度お試しください。'); return; }
  await renderDeckScreen();
  const box = $('deckListBox');
  box.scrollTop = box.scrollHeight;
});

// 設定: 編成の名前を変える/編成を削除する
let settingsDeckId = null;
function openDeckSettings(id) {
  settingsDeckId = String(id);
  $('deckNameInput').value = deckName(id);
  $('deckSettingsMessage').textContent = '';
  $('deckSettings').classList.remove('hidden');
  renderSleeveChoices();
}
// スリーブ: 「スリーブ」ボタンを押すと、持っているスリーブの一覧が出て、そこから選ぶ。選ぶとすぐ保存する。
// スリーブは1個で1つの編成にだけつけられる(別の編成につけていると、バッグには残っていないので選べない)
function currentSleeveName() {
  const deck = deckList.find(d => d.id === settingsDeckId);
  const s = deck && deck.sleeve && SLEEVES.find(x => x.id === deck.sleeve);
  return s ? s.name : 'なし';
}
function renderSleeveChoices() { $('deckSleeveBtn').textContent = 'スリーブ: ' + currentSleeveName(); }
$('deckSleeveBtn').addEventListener('click', async () => {
  const box = $('sleevePickerList');
  box.textContent = '';
  $('sleevePicker').classList.remove('hidden');
  const bag = (window.getBagItems ? await window.getBagItems() : null) || {};
  const deck = deckList.find(d => d.id === settingsDeckId);
  if (!deck) return;
  const mine = deck.sleeve || null;
  const options = [{ id: null, name: 'なし' }].concat(SLEEVES.filter(s => (bag[s.id] || 0) > 0 || s.id === mine));
  options.forEach(o => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sleeve-choice' + (mine === o.id ? ' active' : '');
    const pic = document.createElement('span');
    pic.className = 'sleeve-choice-pic';
    if (o.image) pic.style.background = 'url("' + o.image + '") center/100% 100% no-repeat';
    const nm = document.createElement('span');
    nm.textContent = o.name;
    b.append(pic, nm);
    if (o.id) { const left = document.createElement('small'); left.textContent = mine === o.id ? 'つけています' : '残り ' + (bag[o.id] || 0) + ' 個'; b.appendChild(left); }
    b.addEventListener('click', async () => {
      if (mine !== o.id) {
        const res = await window.setDeckSleeve(settingsDeckId, o.id);
        if (!res.ok) { $('deckSettingsMessage').textContent = res.reason === 'none' ? 'そのスリーブは、バッグにありません。' : '保存に失敗しました。もう一度お試しください。'; $('sleevePicker').classList.add('hidden'); return; }
        await loadDeckList();
        renderSleeveChoices();
      }
      $('sleevePicker').classList.add('hidden');
    });
    box.appendChild(b);
  });
  if (options.length === 1) { const p = document.createElement('p'); p.className = 'field-help'; p.textContent = 'スリーブは、ショップのスリーブの欄で買えます。買うとバッグに入ります。'; box.appendChild(p); }
});
$('sleevePickerClose').addEventListener('click', () => $('sleevePicker').classList.add('hidden'));
$('deckSettingsClose').addEventListener('click', () => $('deckSettings').classList.add('hidden'));
$('deckNameSave').addEventListener('click', async () => {
  const name = $('deckNameInput').value.trim();
  const message = $('deckSettingsMessage');
  if (!name) { message.textContent = '名前を入れてください。'; return; }
  const saved = await window.saveDeckList(deckList.map(d => d.id === settingsDeckId ? Object.assign({}, d, { name }) : d));
  if (!saved) { message.textContent = '保存に失敗しました。もう一度お試しください。'; return; }
  $('deckSettings').classList.add('hidden');
  await renderDeckScreen();
});
$('deckDelete').addEventListener('click', async () => {
  const message = $('deckSettingsMessage');
  if (deckList.length <= 1) { message.textContent = '最後の編成は削除できません。'; return; }
  const id = settingsDeckId;
  if (!await askDialog('「' + deckName(id) + '」を削除しますか?\n(中のカードは、ほかの編成で使えるようになります)', '削除する')) return;
  const rest = deckList.filter(d => d.id !== id);
  if (window.setDeckSleeve) await window.setDeckSleeve(id, null);   // つけていたスリーブは、バッグに戻す
  // 先にデッキのデータ(入れていたカードの記録)を消し、そのあと一覧から外す。途中で失敗しても、データだけが残ることはない
  if (!await window.saveDeck(id, [])) { message.textContent = '削除に失敗しました。もう一度お試しください。'; return; }
  if (!await window.saveDeckList(rest)) { message.textContent = '削除に失敗しました。もう一度お試しください。'; return; }
  if (window.getCurrentDeckId && await window.getCurrentDeckId() === id) await window.setCurrentDeckId(rest[0].id);   // 使用中だった編成なら、先頭の編成に切り替える
  $('deckSettings').classList.add('hidden');
  await renderDeckScreen();
});

$('backToLobby').addEventListener('click', () => {
  $('deckScreen').classList.add('hidden');
  $('mainMenu').classList.remove('hidden');
});

// ===== ドラッグ操作(マウス・タッチ画面・ペンで同じように動く) =====
// el をドラッグして、落とせる場所(targetAt が返す要素)で離すと opts.onDrop(落とした場所) が呼ばれる。
// ドラッグせずに離したときは、ふつうのクリックとして動く。
//   opts.targetAt(指の下の要素, x, y) : 落とせる場所の要素を返す(なければ null)
//   opts.onStart() / opts.onEnd() : ドラッグの開始・終了
//   opts.onHover(場所, 前の場所) : 落とせる場所の上に来た・離れたとき
//   opts.ghostParent : 動くカードの見た目を入れる親(省略時は body)
//   opts.horizontalOnTouch : タッチでは、横方向に動かしたときだけドラッグにする(縦は一覧のスクロール)
// ブラウザ標準のドラッグ(選択した文字や画像のドラッグ)が始まると、ポインターの動きが打ち切られて(pointercancel)、
// カードのドラッグが急に効かなくなる。このゲームは標準のドラッグを使わないので、ぜんぶ止めておく
document.addEventListener('dragstart', (event) => event.preventDefault(), true);
function setupPointerDrag(el, opts) {
  const THRESHOLD = 8;
  let start = null;
  let dragging = false;
  let ghost = null;
  let target = null;
  let swallowClick = false;

  el.addEventListener('click', (event) => {
    if (swallowClick) {
      swallowClick = false;
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  }, true);
  el.addEventListener('contextmenu', (event) => event.preventDefault());

  function moveGhost(event) {
    if (!ghost) return;
    const parent = ghost.parentElement;
    const base = parent === document.body ? { left: 0, top: 0 } : parent.getBoundingClientRect();
    ghost.style.left = (event.clientX - base.left - ghost.offsetWidth / 2) + 'px';
    ghost.style.top = (event.clientY - base.top - ghost.offsetHeight / 2) + 'px';
  }

  function finish() {
    if (ghost) ghost.remove();
    ghost = null;
    if (dragging && opts.onHover && target) opts.onHover(null, target);
    target = null;
    if (dragging && opts.onEnd) opts.onEnd();
    dragging = false;
    start = null;
  }

  el.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    start = { x: event.clientX, y: event.clientY, id: event.pointerId };
    // 素早く動かしてカードの外に出ても、動きを追い続ける
    try { el.setPointerCapture(event.pointerId); } catch (error) { /* 無視してよい */ }
  });

  el.addEventListener('pointermove', (event) => {
    if (!start || event.pointerId !== start.id) return;
    if (!dragging) {
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (Math.hypot(dx, dy) < THRESHOLD) return;
      if (event.pointerType === 'touch' && opts.horizontalOnTouch && Math.abs(dy) > Math.abs(dx)) {
        start = null;
        return;
      }
      dragging = true;
      const parent = opts.ghostParent || document.body;
      if (opts.noGhost) {   // カードは動かさず、動きだけを知らせる(アタックの狙い線など)
        if (opts.onStart) opts.onStart();
      } else {
      ghost = document.createElement('div');
      ghost.className = 'drag-ghost';
      ghost.style.position = parent === document.body ? 'fixed' : 'absolute';
      ghost.style.width = el.offsetWidth + 'px';
      ghost.style.height = el.offsetHeight + 'px';
      ghost.innerHTML = el.innerHTML;
      if (el.classList.contains('zukan-item')) {   // 編成の一覧から運ぶときは、カードだけ(名前や「デッキに入っています」は出さない)
        ghost.querySelectorAll('.zukan-name, .deck-copy-info').forEach(x => x.remove());
        const f = el.querySelector('.card-face');
        if (f) ghost.style.height = f.offsetHeight + 'px';
      }
      ghost.dataset.from = el.className;
      parent.appendChild(ghost);
      if (opts.onStart) opts.onStart();
      }
    }
    event.preventDefault();
    moveGhost(event);
    if (opts.onMove) opts.onMove(event);
    const under = document.elementFromPoint(event.clientX, event.clientY);
    const next = under && opts.targetAt ? opts.targetAt(under, event.clientX, event.clientY) : null;
    if (next !== target) {
      if (opts.onHover) opts.onHover(next, target);
      target = next;
    }
  });

  el.addEventListener('pointerup', (event) => {
    if (!start || event.pointerId !== start.id) return;
    if (dragging) {
      swallowClick = true;
      setTimeout(() => { swallowClick = false; }, 0);
      const dropped = target;
      finish();
      if (dropped && opts.onDrop) opts.onDrop(dropped);
    } else {
      start = null;
    }
  });
  el.addEventListener('pointercancel', finish);
}

// ===== デッキ編集画面 =====
let editingDeckId = null;
let editingDeckCards = []; // デッキに入れたカード(カード実装後に使用)
let editingDeckLoaded = false; // 保存済みのデッキを読み込めたか
let editingOtherUsed = {}; // ほかの編成が使っているカードの枚数 { カードid: 枚数 }

let ownedCardCounts = {};   // 持っているカードの枚数 { カードid: 枚数 }
// 持っているカードの記録を、Firebaseから読み込み直す(取得できないときは、いまの記録のまま)
async function refreshOwnedCards() {
  const counts = window.getOwnedCardCounts ? await window.getOwnedCardCounts() : null;
  if (counts) { ownedCardCounts = counts; ownedCardIds = Object.keys(counts); }
}

// デッキに入っている、そのカードの枚数
function countInDeck(cardId) {
  return editingDeckCards.filter(id => id === cardId).length;
}

// 右: 持っているカードを、カード番号の早い順に表示する(検索欄の文字とタグでしぼりこむ)
//   カードを1回押すと拡大表示、ドラッグして左の枠に落とすとデッキに入る
// カードの並び替え(バッグ・図鑑・編成画面の右で、同じ並びの種類を使う)。ボタンを押すたびに、次の種類へ切り替わる
const SORT_MODES = [['number', '番号順'], ['cost', 'コスト順'], ['type', '種類順'], ['rarity', 'レアリティ順'], ['atk', 'ATK順'], ['hp', 'HP順']];
const cardSortMode = { deck: 'number', zukan: 'number', bag: 'number' };
const sortLabel = (target) => (SORT_MODES.find(m => m[0] === cardSortMode[target]) || SORT_MODES[0])[1];
function compareCards(target) {
  const mode = cardSortMode[target];
  const typeOrder = (c) => ['type_ace', 'type_anima', 'type_unit', 'type_spell', 'type_support', 'type_weapon', 'type_token'].findIndex(t => (c.tags || []).includes(t));
  const stat = (c, k) => (typeof c[k] === 'number' ? c[k] : -1);
  return (a, b) => {
    let d = 0;
    if (mode === 'cost') d = (a.cost || 0) - (b.cost || 0);
    else if (mode === 'type') d = typeOrder(a) - typeOrder(b);
    else if (mode === 'rarity') d = RARITIES.indexOf(cardRarity(b)) - RARITIES.indexOf(cardRarity(a));
    else if (mode === 'atk') d = stat(b, 'atk') - stat(a, 'atk');
    else if (mode === 'hp') d = stat(b, 'hp') - stat(a, 'hp');
    return d || a.number - b.number;
  };
}
function nextSortMode(target) {
  const i = SORT_MODES.findIndex(m => m[0] === cardSortMode[target]);
  cardSortMode[target] = SORT_MODES[(i + 1) % SORT_MODES.length][0];
}

function renderCardList() {
  $('sortCardBtn').textContent = sortLabel('deck');
  const keyword = $('cardSearch').value.trim();
  const list = $('ownedCardList');
  list.textContent = '';
  CARDS.slice()
    .sort(compareCards('deck'))
    .filter(card => isCardOwned(card) && !isTokenCard(card))
    .filter(card => keyword === '' || card.name.includes(keyword))
    .filter(card => cardMatchesTags(card, tagFilters.deck))
    .forEach(card => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'zukan-item owned-card';
      item.style.touchAction = 'pan-y'; // タッチでは、縦=一覧のスクロール、横=ドラッグ
      const face = document.createElement('div');
      face.className = 'card-face owned';
      face.textContent = card.number;
      paintCard(face, card);
      const name = document.createElement('div');
      name.className = 'zukan-name';
      name.textContent = card.name;
      const owned = document.createElement('div');
      owned.className = 'open-result-count';
      owned.textContent = '×' + availableCopies(card);   // この編成に入れられる枚数(持っている枚数 - ほかの編成で使っている枚数)
      const info = document.createElement('div');
      info.className = 'deck-copy-info';
      const count = countInDeck(card.id);
      if (count > 0) {
        info.textContent = getCardType(card) === 'normal'
          ? 'デッキ内 ' + count + '/' + Math.min(copyLimit(card), availableCopies(card))
          : 'デッキに入っています';
      } else if (availableCopies(card) < 1) {
        info.textContent = '他の編成で使用中';
        item.classList.add('unavailable');
      }
      face.appendChild(owned);
      item.append(face, name, info);
      item.addEventListener('click', () => openCardZoom(card));
      // ドラッグして左のデッキの枠に落とすと、デッキに入る
      setupPointerDrag(item, {
        horizontalOnTouch: true,
        targetAt: (under) => under.closest('#deckEditDeckArea'),
        onHover: (next, prev) => {
          if (prev) prev.classList.remove('dragover');
          if (next) next.classList.add('dragover');
        },
        onDrop: () => addCardToDeck(card)
      });
      list.appendChild(item);
    });
}

// 左: デッキに入れたカード(エーススペックの枠・アニマの枠・通常のカードの枠)
function createDeckSlot(card, label, special) {
  const slot = document.createElement('div');
  slot.className = 'deck-slot' + (special ? ' special' : '') + (card ? ' filled' : '');
  const frame = document.createElement('div');
  frame.className = 'deck-slot-frame';
  frame.textContent = card ? card.number : label;
  if (card) paintCard(frame, card);
  const name = document.createElement('div');
  name.className = 'deck-slot-name';
  name.textContent = card ? card.name : '';
  slot.append(frame, name);
  if (card) {
    frame.addEventListener('click', () => openCardZoom(card));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'deck-slot-remove';
    remove.textContent = '×';
    remove.setAttribute('aria-label', card.name + 'をデッキから外す');
    remove.addEventListener('click', (event) => {
      event.stopPropagation();
      removeCardFromDeck(card.id);
    });
    slot.appendChild(remove);
  }
  return slot;
}

// デッキ内の並び: ユニット → スペル → ウェポン → サポート
const DECK_TYPE_ORDER = ['type_unit', 'type_spell', 'type_weapon', 'type_support'];
const deckTypeRank = (c) => { const i = DECK_TYPE_ORDER.findIndex(t => (c.tags || []).includes(t)); return i < 0 ? DECK_TYPE_ORDER.length : i; };
function renderDeckArea() {
  const area = $('deckEditDeckArea');
  area.textContent = '';
  const cards = editingDeckCards
    .map(id => CARDS.find(c => c.id === id))
    .filter(card => !!card);
  const ace = cards.find(c => getCardType(c) === 'ace');
  const anima = cards.find(c => getCardType(c) === 'anima');
  const normals = cards
    .filter(c => getCardType(c) === 'normal')
    .sort((a, b) => deckTypeRank(a) - deckTypeRank(b) || a.number - b.number);   // ユニット → スペル → ウェポン → サポート、その中は番号順

  const top = document.createElement('div');
  top.className = 'deck-top-row';
  const title = document.createElement('div');
  title.className = 'deck-title';
  title.textContent = deckName(editingDeckId);
  const count = document.createElement('small');
  count.textContent = (normals.length + (ace ? 1 : 0) + (anima ? 1 : 0)) + '/' + DECK_TOTAL + '枚';
  title.appendChild(count);
  top.append(createDeckSlot(ace, 'エース\nスペック', true), createDeckSlot(anima, 'アニマ', true), title);

  const grid = document.createElement('div');
  grid.className = 'deck-grid';
  for (let i = 0; i < DECK_RULES.normalCount; i++) {
    grid.appendChild(createDeckSlot(normals[i] || null, '通常', false));
  }
  area.append(top, grid);
}

// デッキにカードを入れる
//   エーススペックとアニマは1枚ずつの枠。別のカードを入れたら入れ替わる
//   通常のカードは、50枚まで、同名カードは4枚まで
function addCardToDeck(card) {
  const message = $('deckEditMessage');
  if (!editingDeckLoaded) {
    message.textContent = 'デッキを読み込み中です。少し待ってください。';
    return;
  }
  if (isTokenCard(card)) {
    message.textContent = '「' + card.name + '」はトークンなので、デッキには入れられません。';
    return;
  }
  const type = getCardType(card);
  if (type === 'normal') {
    const normalCount = editingDeckCards.filter(id => {
      const c = CARDS.find(x => x.id === id);
      return c && getCardType(c) === 'normal';
    }).length;
    if (normalCount >= DECK_RULES.normalCount) {
      message.textContent = '通常のカードは' + DECK_RULES.normalCount + '枚までです。';
      return;
    }
    const limit = Math.min(copyLimit(card), availableCopies(card));
    if (countInDeck(card.id) >= limit) {
      const other = editingOtherUsed[card.id] || 0;
      message.textContent = limit >= copyLimit(card)
        ? '「' + card.name + '」は' + copyLimit(card) + '枚までです。'
        : other > 0
          ? '「' + card.name + '」は、ほかの編成で' + other + '枚使っているため、' + limit + '枚までです。'
          : '「' + card.name + '」は' + limit + '枚しか持っていません。';
      return;
    }
  } else {
    if (!editingDeckCards.includes(card.id) && availableCopies(card) < 1) {
      message.textContent = '「' + card.name + '」は、ほかの編成で使っているため入れられません。';
      return;
    }
    editingDeckCards = editingDeckCards.filter(id => {
      const c = CARDS.find(x => x.id === id);
      return !(c && getCardType(c) === type);
    });
  }
  editingDeckCards.push(card.id);
  message.textContent = '';
  renderDeckArea();
  renderCardList();
}

function removeCardFromDeck(cardId) {
  const index = editingDeckCards.indexOf(cardId);
  if (index === -1) return;
  editingDeckCards.splice(index, 1);
  $('deckEditMessage').textContent = '';
  renderDeckArea();
  renderCardList();
}

// 編集画面を開く。ほかの編成で使っているカードの枚数も調べておく(カードはすべての編成で共有で、余っていない分は入れられない)
async function openDeckEditor(deckId) {
  deckId = String(deckId);
  const saveButton = $('saveDeckAndBack');
  editingDeckId = deckId;
  editingDeckCards = [];
  editingOtherUsed = {};
  editingDeckLoaded = false;
  $('cardSearch').value = '';
  $('deckEditMessage').textContent = '';
  // 保存済みのデッキを読み込むまでは保存できない(空で上書きしないため)
  saveButton.textContent = '保存して戻る';
  saveButton.disabled = true;
  // 画面は先に開き、保存済みのデッキはあとから読み込む
  $('deckEditScreen').classList.remove('hidden');
  renderDeckArea();
  renderCardList();
  try {
    const saved = await window.getDeck(deckId);
    const used = await usedByOtherDecks(deckId);
    await refreshOwnedCards();
    if (editingDeckId !== deckId) return;
    editingDeckCards = saved;
    editingOtherUsed = used;
    editingDeckLoaded = true;
    saveButton.disabled = false;
    renderDeckArea();
    renderCardList();
  } catch (error) {
    console.error('デッキの読み込みに失敗しました:', error);
    if (editingDeckId !== deckId) return;
    $('deckEditMessage').textContent = 'デッキの読み込みに失敗しました。保存はできません。';
    saveButton.textContent = '保存せず戻る';
    saveButton.disabled = false;
  }
}

// 指定した編成以外の編成が使っているカードの枚数 { カードid: 枚数 }
async function usedByOtherDecks(exceptId) {
  const used = {};
  for (const deck of deckList) {
    if (deck.id === String(exceptId)) continue;
    const ids = await window.getDeck(deck.id);
    (Array.isArray(ids) ? ids : []).forEach(id => { used[id] = (used[id] || 0) + 1; });
  }
  return used;
}
// この編成に入れられるカードの枚数(持っている枚数 - ほかの編成で使っている枚数)
function availableCopies(card) {
  return Math.max(0, (ownedCardCounts[card.id] || 0) - (editingOtherUsed[card.id] || 0));
}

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
  updateDeckCovers();
});

// ===== 図鑑画面 =====
const UNKNOWN_NAME = '？？？';

// 持っているカードか(持っているカードの記録は、表示順の number ではなく id で見る)
// トークンを出すカード(トークンの id → それを出すカードの id の一覧)
let tokenSourceMap = null;
function tokenSources(tokenId) {
  if (!tokenSourceMap) {
    tokenSourceMap = {};
    const walk = (o, cardId) => {
      if (!o || typeof o !== 'object') return;
      if (o.summonToken && o.summonToken.id) (tokenSourceMap[o.summonToken.id] = tokenSourceMap[o.summonToken.id] || []).push(cardId);
      Object.keys(o).forEach(k => { if (o[k] && typeof o[k] === 'object') walk(o[k], cardId); });
    };
    CARDS.forEach(c => { if (!isTokenCard(c)) walk(c, c.id); });
  }
  return tokenSourceMap[tokenId] || [];
}
// トークンは、それを出すカードを1枚でも持っていれば、図鑑に載る(カード自体は手に入らないため)
function isCardOwned(card) {
  if (ownedCardIds.includes(card.id)) return true;
  return isTokenCard(card) && tokenSources(card.id).some(id => ownedCardIds.includes(id));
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
  $('sortZukanBtn').textContent = sortLabel('zukan');
  CARDS.slice()
    .sort(compareCards('zukan'))
    .filter(card => keyword === '' || getDisplayName(card).includes(keyword))
    .filter(card => cardMatchesTags(card, tagFilters.zukan))
    .forEach(card => {
      const owned = isCardOwned(card);
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'zukan-item';
      const face = document.createElement('div');
      face.className = 'card-face ' + (owned ? 'owned' : 'unowned');
      if (owned) { face.textContent = card.number; paintCard(face, card); }
      const name = document.createElement('div');
      name.className = 'zukan-name';
      name.textContent = getDisplayName(card);
      item.append(face, name);
      addLoreDot(item, card);
      item.addEventListener('click', () => openCardZoom(card, { zukan: true }));
      list.appendChild(item);
    });
}

async function openZukan() {
  $('zukanSearch').value = '';
  renderZukan();
  $('zukanScreen').classList.remove('hidden');
  await refreshOwnedCards();
  await refreshLoreBadge();
  renderZukan();
}

let zoomedCard = null;

// 拡大したカードの表示を、表・裏に合わせて更新する
//   アニマ(持っているもの)だけ、押すと表と裏が回転して切り替わる
//   持っていないカードは、種類が分からないよう、どれも回転しない
function updateCardZoomView(flipped) {
  const zoomCard = $('zoomCard');
  zoomCard.classList.toggle('flipped', flipped);
  const face = flipped ? zoomedCard.back : zoomedCard;
  const zf = $('zoomFront');
  if (zoomImage && !flipped && zoomedCard.image) { zf.style.background = 'url("' + zoomedCard.image + '") center/100% 100% no-repeat'; zf.textContent = ''; }
  else { zf.style.background = ''; if (zoomImage) zf.textContent = (zoomReveal || isCardOwned(zoomedCard)) ? zoomedCard.number : ''; }
  $('zoomName').textContent = (zoomReveal || isCardOwned(zoomedCard)) ? face.name : UNKNOWN_NAME;
  $('zoomText').textContent = (zoomReveal || isCardOwned(zoomedCard)) ? (face.text || '') : '';
  if (zoomCard.classList.contains('flippable')) {
    $('zoomHint').textContent = (flipped ? '裏(オリジン)' : '表(ユニット)') + '　押すと裏返ります';
  }
}

// opts.reveal: 持っていなくても表を見せる(バトル用) / opts.noFlip: 押しても裏返さない(アニマは解放まで裏を見せない)
let zoomReveal = false, zoomImage = false;   // zoomImage: 絵があるカードは、絵を出す(墓地から開いたとき)
// opts.tabs: [{ label, card }] を渡すと、拡大表示の下に切り替えボタンが並ぶ(バトルで、装備しているカードの詳細を見る用)。opts.active: いま選んでいる番号
function openCardZoom(card, opts = {}) {
  zoomReveal = !!opts.reveal;
  const tabsBox = $('zoomEquips');
  tabsBox.textContent = '';
  (opts.tabs || []).forEach((tab, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'zoom-tab' + (i === opts.active ? ' active' : '');
    b.textContent = tab.label;
    b.addEventListener('click', (event) => { event.stopPropagation(); openCardZoom(tab.card, Object.assign({}, opts, { active: i })); });
    tabsBox.appendChild(b);
  });
  const owned = opts.reveal || isCardOwned(card);
  const lore = $('zoomLore');
  lore.classList.add('hidden'); lore.textContent = '';
  if (opts.zukan && owned && getCardType(card) === 'ace') {   // 図鑑のエーススペックだけ、「設定」で詳細を見られる
    renderAceLore(lore, card);
    lore.classList.remove('hidden');   // 開いたらすぐ、右に出す
    claimLore(card);
  }
  const flippable = owned && !!card.back && !opts.noFlip;
  const zoomCard = $('zoomCard');
  zoomedCard = card;
  zoomCard.className = 'zoom-card ' + (owned ? 'owned' : 'unowned') + (flippable ? ' flippable' : '');
  if (owned) paintCard(zoomCard, card);
  zoomCard.setAttribute('role', flippable ? 'button' : 'img');
  zoomCard.tabIndex = flippable ? 0 : -1;
  zoomImage = !!opts.image;
  $('zoomFront').textContent = owned && !(zoomImage && card.image) ? card.number : '';
  $('zoomBack').textContent = flippable ? 'オリジン' : '';
  $('zoomHint').textContent = '';
  updateCardZoomView(false);
  $('cardZoom').classList.remove('hidden');
}

// エーススペックの設定を初めて開いたときの報酬(夢晶石)。受け取り済みかどうかは、Firebase に記録する
let loreClaimed = {}, loreBusy = false;
// 設定を読む報酬: エーススペックはすべて、夢晶石500個(card.lore.reward で、カードごとに変えられる)
const LORE_ACE_REWARD = 500;
const loreRewardOf = (card) => !card.lore ? 0 : card.lore.reward != null ? card.lore.reward : (getCardType(card) === 'ace' ? LORE_ACE_REWARD : 0);
const loreUnclaimed = (card) => loreRewardOf(card) > 0 && isCardOwned(card) && !loreClaimed[card.id];
async function refreshLoreBadge() {
  if (window.getLoreClaimed && window.firebaseAuthReady) loreClaimed = await window.getLoreClaimed();
  setBadge('図鑑', CARDS.some(loreUnclaimed));
}
async function claimLore(card) {
  if (!loreUnclaimed(card) || loreBusy || !window.claimLoreReward) return;
  loreBusy = true;
  try {
    const r = await window.claimLoreReward(card.id, loreRewardOf(card));
    if (r === 'given' || r === 'already') {
      loreClaimed[card.id] = true;
      setBadge('図鑑', CARDS.some(loreUnclaimed));
      if (!$('zukanScreen').classList.contains('hidden')) renderZukan();
      if (r === 'given') noticeDialog('「' + card.name + '」の設定を読んで、夢晶石を' + loreRewardOf(card) + '個受け取りました!');
    }
  } finally { loreBusy = false; }
}
// 受け取っていない報酬のある図鑑のカードに付ける、赤い丸
function addLoreDot(cell, card) {
  if (!loreUnclaimed(card)) return;
  const dot = document.createElement('span');
  dot.className = 'notify-dot';
  cell.appendChild(dot);
}

// エーススペックの「設定」: カードのデータから作る項目と、card.lore(読み物の設定: story など)を並べる
function renderAceLore(box, card) {
  const labelOf = (id) => { for (const g of TAG_GROUPS) { const t = g.tags.find(t => t.id === id); if (t) return t.label; } return id; };
  const from = card.evolveFrom ? CARDS.find(c => c.id === card.evolveFrom) : null;
  const rows = (card.lore && card.lore.blessing ? [['天恵', '「' + card.lore.blessing + '」']] : []).concat([
    ['種族', (card.tags || []).filter(t => t.startsWith('race_')).map(labelOf).join(' / ') || 'なし'],
    ['コスト', String(card.cost)],
    ['ATK / HP', card.atk + ' / ' + card.hp],
    ['ヒット', card.hit ? String(card.hit) : '1'],
    ['進化前のユニット', from ? from.name : 'なし'],
    ['武器種', card.weaponType || 'なし']
  ]).concat((card.lore && card.lore.profile) || []);
  const dl = document.createElement('div');
  dl.className = 'zoom-lore-rows';
  rows.forEach(([k, v]) => {
    const r = document.createElement('div');
    const a = document.createElement('span'), b = document.createElement('span');
    a.textContent = k; b.textContent = v;
    r.append(a, b);
    dl.appendChild(r);
  });
  box.appendChild(dl);
  if (card.lore && card.lore.story) {
    const s = document.createElement('p');
    s.className = 'zoom-lore-story';
    s.textContent = card.lore.story;
    box.appendChild(s);
  }
  box.addEventListener('click', (event) => event.stopPropagation());
}

// アニマの拡大表示を押したら、表と裏を切り替える
function flipZoomedCard() {
  if (!$('zoomCard').classList.contains('flippable')) return;
  updateCardZoomView(!$('zoomCard').classList.contains('flipped'));
}
$('zoomCard').addEventListener('click', flipZoomedCard);
$('zoomCard').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    flipZoomedCard();
  }
});

function closeCardZoom() {
  $('cardZoom').classList.add('hidden');
}

$('zukanSearch').addEventListener('input', renderZukan);
$('openZukanFilter').addEventListener('click', () => openTagFilter('zukan'));
$('sortZukanBtn').addEventListener('click', () => { nextSortMode('zukan'); renderZukan(); });
$('sortCardBtn').addEventListener('click', () => { nextSortMode('deck'); renderCardList(); });
$('closeZukan').addEventListener('click', () => {
  $('zukanScreen').classList.add('hidden');
});
// 拡大されたカード以外の場所を押すと図鑑に戻る
$('cardZoom').addEventListener('click', (event) => {
  if (!event.target.closest('.zoom-card, .zoom-equips')) closeCardZoom();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !$('cardZoom').classList.contains('hidden')) closeCardZoom();
});

// 画面の真ん中に出す窓。askDialog は「購入する/やめる」を選ばせ、noticeDialog は「OK」だけ。押した結果を待てる
// qty を渡すと個数を選ぶボタンが付き、OK のときは選んだ個数が返る({ max, unitPrice })
function showDialog(message, okLabel, cancelLabel, qty) {
  return new Promise(resolve => {
    const modal = $('dialogModal');
    $('dialogMessage').classList.remove('left');
    $('dialogMessage').textContent = message;
    $('dialogOk').textContent = okLabel;
    $('dialogCancel').textContent = cancelLabel || '';
    $('dialogCancel').style.display = cancelLabel ? '' : 'none';
    let n = 1;
    const qtyBox = $('dialogQty');
    qtyBox.classList.toggle('hidden', !qty);
    const refresh = () => {
      $('qtyValue').textContent = n;
      $('qtyMinus').disabled = n <= 1;
      $('qtyPlus').disabled = !qty || n >= qty.max;
      $('qtyTotal').textContent = qty ? '合計 ' + (n * qty.unitPrice).toLocaleString() + ' 夢晶石' : '';
    };
    if (qty) {
      $('qtyMinus').onclick = () => { if (n > 1) { n--; refresh(); } };
      $('qtyPlus').onclick = () => { if (n < qty.max) { n++; refresh(); } };
      refresh();
    }
    modal.classList.remove('hidden');
    const done = (value) => {
      modal.classList.add('hidden');
      $('dialogOk').onclick = $('dialogCancel').onclick = $('qtyMinus').onclick = $('qtyPlus').onclick = null;
      resolve(value === true && qty ? n : value);
    };
    $('dialogOk').onclick = () => done(true);
    $('dialogCancel').onclick = () => done(false);
    $('dialogOk').focus();
  });
}
const askDialog = (message, okLabel = 'OK', cancelLabel = 'やめる', qty = null) => showDialog(message, okLabel, cancelLabel, qty);
const noticeDialog = (message) => showDialog(message, 'OK', '');

// 選択肢のボタンを並べる窓。選んだ番号を返す(「やめる」なら -1)。choices: [{ label, sub }]
function choiceDialog(message, choices) {
  return new Promise(resolve => {
    const modal = $('dialogModal');
    $('dialogMessage').textContent = message;
    $('dialogOk').style.display = 'none';
    $('dialogCancel').textContent = 'やめる';
    $('dialogCancel').style.display = '';
    $('dialogQty').classList.add('hidden');
    const box = $('dialogChoices');
    box.textContent = '';
    box.classList.remove('hidden');
    const done = (value) => {
      modal.classList.add('hidden');
      box.classList.add('hidden');
      box.textContent = '';
      $('dialogOk').style.display = '';
      $('dialogCancel').onclick = null;
      resolve(value);
    };
    choices.forEach((choice, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dialog-choice';
      b.textContent = choice.label;
      if (choice.sub) { const sub = document.createElement('small'); sub.textContent = choice.sub; b.appendChild(sub); }
      b.addEventListener('click', () => done(i));
      box.appendChild(b);
    });
    $('dialogCancel').onclick = () => done(-1);
    modal.classList.remove('hidden');
  });
}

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
  renderShopItems();
}

// 汎用カードの欄に商品を並べる。1回限りの商品は、買ったあとは「購入済み」になる
let purchasedItemIds = [];
let shopBusy = false;
async function renderShopItems() {
  const ids = window.getPurchasedItemIds ? await window.getPurchasedItemIds() : null;
  if (Array.isArray(ids)) purchasedItemIds = ids;
  const box = $('shopItems-general');
  box.textContent = '';
  const grid = document.createElement('div');
  grid.className = 'shop-grid';
  SHOP_ITEMS.forEach(item => {
    const bought = item.once && purchasedItemIds.includes(item.id);
    const tile = document.createElement('div');
    tile.className = 'shop-item' + (bought ? ' bought' : '');
    const img = document.createElement('img');
    img.className = 'shop-item-image';
    img.src = item.image;
    img.alt = item.name;
    const name = document.createElement('div');
    name.className = 'shop-item-name';
    name.textContent = item.name;
    const note = document.createElement('div');
    note.className = 'shop-item-note';
    note.textContent = item.once ? '1回限り' : '';
    const buy = document.createElement('button');
    buy.type = 'button';
    buy.className = 'shop-buy';
    buy.disabled = bought;
    if (bought) {
      buy.textContent = '購入済み';
    } else {
      const gem = document.createElement('img');
      gem.className = 'gem-icon';
      gem.src = 'images/gem.png';
      gem.alt = '夢晶石';
      buy.append(gem, document.createTextNode(item.price.toLocaleString()));
      buy.addEventListener('click', () => buyShopItem(item));
    }
    tile.append(img, name, note, buy);
    grid.appendChild(tile);
  });
  box.appendChild(grid);
  renderSleeveShop();
}
// スリーブの欄: 何個でも買える。買うとバッグに入り、編成の設定でつける(1個で1つの編成)。メールで送ることもできる
const SLEEVE_ITEMS = SLEEVES.map(s => Object.assign({ once: false, sleeve: true }, s));
function renderSleeveShop() {
  const box = $('shopItems-sleeve');
  box.textContent = '';
  const grid = document.createElement('div');
  grid.className = 'shop-grid';
  SLEEVE_ITEMS.forEach(item => {
    const bought = false;
    const tile = document.createElement('div');
    tile.className = 'shop-item';
    const img = document.createElement('img');
    img.className = 'shop-item-image sleeve-image';
    img.src = item.image;
    img.alt = item.name;
    const name = document.createElement('div');
    name.className = 'shop-item-name';
    name.textContent = item.name;
    const note = document.createElement('div');
    note.className = 'shop-item-note';
    note.textContent = '';
    const buy = document.createElement('button');
    buy.type = 'button';
    buy.className = 'shop-buy';
    {
      const gem = document.createElement('img');
      gem.className = 'gem-icon';
      gem.src = 'images/gem.png';
      gem.alt = '夢晶石';
      buy.append(gem, document.createTextNode(item.price.toLocaleString()));
      buy.addEventListener('click', () => buyShopItem(item));
    }
    tile.append(img, name, note, buy);
    grid.appendChild(tile);
  });
  box.appendChild(grid);
}

async function buyShopItem(item) {
  if (shopBusy) return;
  if (!window.purchaseShopItem) { await noticeDialog('ログインが終わっていないため、まだ買えません。'); return; }
  const gems = Number(document.querySelector('.gem-count').textContent) || 0;
  const max = item.once ? 1 : (item.price > 0 ? Math.max(1, Math.min(99, Math.floor(gems / item.price))) : 99);   // 1回限りは1個まで。ほかは持っている石で買える数まで
  const count = await askDialog(item.name + ' を買いますか?' + (item.once ? '\n(1回しか買えません)' : ''), '購入する', 'やめる', { max, unitPrice: item.price });
  if (!count) return;
  shopBusy = true;
  const result = await window.purchaseShopItem(item.id, item.price, item.once, count, !!item.noBag);
  shopBusy = false;
  if (result.ok) {
    await noticeDialog(item.sleeve ? item.name + (count > 1 ? ' を' + count + '個' : ' を') + '購入しました!バッグに入れました。編成の「設定」から、編成につけられます(1個で1つの編成)。' : item.name + (count > 1 ? ' を' + count + '個' : ' を') + '購入しました!バッグに入れました。バッグから開けると、カードが手に入ります。');
  } else {
    await noticeDialog({ bought: 'この商品はすでに購入済みです。', gems: '夢晶石が足りません。', login: 'ログインが終わっていないため、まだ買えません。' }[result.reason] || '購入に失敗しました。もう一度お試しください。');
  }
  renderShopItems();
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

// ===== バッグ(買った商品が入る。開けるとカードが手に入る) =====
// 上のページ: パック(まだ開けていないカードパック・構築済みデッキ)/ カード(持っているカード)/ デッキ(デッキのレシピ)/ サプライ(これから)
let bagTab = 'packs';
async function openBag() {
  $('bagScreen').classList.remove('hidden');
  await renderBag();
}
document.querySelectorAll('[data-bag-tab]').forEach(button => {
  button.addEventListener('click', () => { bagTab = button.dataset.bagTab; renderBag(); });
});

// 商品の入れ物(画像・名前・小さな説明・ボタン)をひとつ作る
function makeItemTile(item, noteText, buttonLabel, onClick, extraClass) {
  const tile = document.createElement('div');
  tile.className = 'shop-item' + (extraClass ? ' ' + extraClass : '');
  const img = document.createElement('img');
  img.className = 'shop-item-image';
  img.src = item.image;
  img.alt = item.name;
  const name = document.createElement('div');
  name.className = 'shop-item-name';
  name.textContent = item.name;
  const note = document.createElement('div');
  note.className = 'shop-item-count';
  note.textContent = noteText;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'shop-buy';
  button.textContent = buttonLabel;
  button.addEventListener('click', onClick);
  tile.append(img, name, note, button);
  return tile;
}
function bagMessage(box, text) {
  const empty = document.createElement('div');
  empty.className = 'shop-item-note';
  empty.style.padding = '18px';
  empty.textContent = text;
  box.appendChild(empty);
}

async function renderBag() {
  document.querySelectorAll('[data-bag-tab]').forEach(button => {
    const selected = button.dataset.bagTab === bagTab;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-selected', selected);
  });
  const box = $('bagItems');
  box.textContent = '';
  if (bagTab === 'cards') return renderBagCards(box);
  if (bagTab === 'decks') return renderBagDecks(box);
  if (bagTab === 'supply') return renderBagSleeves(box);
  return renderBagPacks(box);
}

// サプライ: 持っているスリーブ(バッグにあるぶん。編成につけているスリーブは、そこに入っているので数に入らない)
async function renderBagSleeves(box) {
  const items = window.getBagItems ? await window.getBagItems() : null;
  if (!items) return bagMessage(box, 'バッグを読み込めませんでした。');
  const grid = document.createElement('div');
  grid.className = 'shop-grid';
  let any = false;
  SLEEVES.forEach(s => {
    const n = items[s.id] || 0;
    if (n < 1) return;
    any = true;
    const tile = makeItemTile(s, '所持 ' + n + ' 個', '', () => {});
    tile.querySelector('img').classList.add('sleeve-image');
    const btn = tile.querySelector('button');
    if (btn) btn.remove();
    const hint = document.createElement('div');
    hint.className = 'field-help';
    hint.textContent = '編成の「設定」でつけます';
    tile.appendChild(hint);
    grid.appendChild(tile);
  });
  if (!any) return bagMessage(box, 'スリーブはありません。ショップのスリーブの欄で買えます。');
  box.appendChild(grid);
}

// カード: 持っているカードを、枚数つきで並べる
function renderBagCards(box) {
  const owned = CARDS.slice().sort(compareCards('bag')).filter(c => (ownedCardCounts[c.id] || 0) > 0);
  if (!owned.length) return bagMessage(box, 'まだカードを持っていません。');
  const bar = document.createElement('div');
  bar.className = 'bag-sort-row';
  const sortBtn = document.createElement('button');
  sortBtn.type = 'button';
  sortBtn.className = 'card-sort-btn';
  sortBtn.textContent = sortLabel('bag');
  sortBtn.setAttribute('aria-label', '並び替え');
  sortBtn.addEventListener('click', () => { nextSortMode('bag'); box.textContent = ''; renderBagCards(box); });
  bar.appendChild(sortBtn);
  box.appendChild(bar);
  const list = document.createElement('div');
  list.className = 'zukan-list';
  owned.forEach(card => {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'zukan-item';
    const face = document.createElement('div');
    face.className = 'card-face owned';
    face.textContent = card.number;
    paintCard(face, card);
    const name = document.createElement('div');
    name.className = 'zukan-name';
    name.textContent = card.name;
    const n = document.createElement('div');
    n.className = 'open-result-count';
    n.textContent = '×' + ownedCardCounts[card.id];
    face.appendChild(n);
    cell.append(face, name);
    addLoreDot(cell, card);
    cell.addEventListener('click', () => openCardZoom(card, { zukan: true }));
    list.appendChild(cell);
  });
  box.appendChild(list);
}

// デッキ: デッキのレシピ。使うと、選んだ編成にそのとおりのデッキをコピーする
async function renderBagDecks(box) {
  const ids = window.getRecipeIds ? await window.getRecipeIds() : null;
  if (!ids) return bagMessage(box, 'レシピを読み込めませんでした。');
  const items = SHOP_ITEMS.filter(item => item.recipe && ids.includes(item.id));
  if (!items.length) return bagMessage(box, 'デッキのレシピはまだありません。デッキの商品を買って、パックから開けると手に入ります。');
  const grid = document.createElement('div');
  grid.className = 'shop-grid';
  items.forEach(item => {
    const total = Object.values(item.cards).reduce((a, b) => a + b, 0);
    grid.appendChild(makeItemTile({ name: item.name + ' レシピ', image: item.image }, total + '枚', '使う', () => useRecipe(item)));
  });
  box.appendChild(grid);
}

// レシピを使う: どの編成に入れるか選んで、そのとおりのデッキをコピーする(中身は上書き)
async function useRecipe(item) {
  if (shopBusy) return;
  if (!window.getDeck || !window.saveDeck) { await noticeDialog('ログインが終わっていないため、まだ使えません。'); return; }
  await loadDeckList();
  const decks = [];
  for (const d of deckList) decks.push(await window.getDeck(d.id));
  const picked = await choiceDialog('どの編成に適応しますか?', deckList.map((d, i) => ({
    label: d.name,
    sub: decks[i].length ? '今は ' + decks[i].length + '枚(上書きされます)' : '空'
  })));
  if (picked < 0) return;
  const target = deckList[picked];
  // カードはすべての編成で共有。ほかの編成で使っていて、余っていないカードがあれば、適応できない
  await refreshOwnedCards();
  const used = await usedByOtherDecks(target.id);
  const short = Object.keys(item.cards).filter(id => (ownedCardCounts[id] || 0) - (used[id] || 0) < item.cards[id]);
  if (short.length) {
    const names = short.slice(0, 5).map(id => CARDS.find(c => c.id === id).name).join('、');
    await noticeDialog('ほかの編成で使っているカードがあり、' + item.name + 'のとおりには作れません。\n足りないカード: ' + names + (short.length > 5 ? ' ほか' : ''));
    return;
  }
  if (decks[picked].length && !await askDialog(target.name + 'の今の中身は消えて、' + item.name + 'のとおりになります。よろしいですか?', '適応する')) return;
  const cardIds = [];
  Object.keys(item.cards).forEach(id => { for (let k = 0; k < item.cards[id]; k++) cardIds.push(id); });
  shopBusy = true;
  const saved = await window.saveDeck(target.id, cardIds);
  shopBusy = false;
  await noticeDialog(saved ? target.name + 'に ' + item.name + ' を適応しました。' : '適応に失敗しました。もう一度お試しください。');
}

// パック: まだ開けていないカードパック・構築済みデッキ
async function renderBagPacks(box) {
  const items = window.getBagItems ? await window.getBagItems() : null;
  const grid = document.createElement('div');
  grid.className = 'shop-grid';
  let any = false;
  SHOP_ITEMS.forEach(item => {
    const n = items ? (items[item.id] || 0) : 0;
    if (n < 1) return;
    any = true;
    grid.appendChild(makeItemTile(item, '所持 ' + n + ' 個', '開ける', () => openBagItemFor(item)));
  });
  PACKS.filter(pk => pk.selling).forEach(pk => {   // パックとボックスは、別々に並べる
    const n = items ? (items['pack_' + pk.number] || 0) : 0;
    const nb = items ? (items['box_' + pk.number] || 0) : 0;
    if (n > 0) { any = true; grid.appendChild(makeItemTile({ name: '第' + pk.number + '弾 パック', image: pk.packImage }, '所持 ' + n + ' 個', '開ける', () => openPackFor(pk))); }
    if (nb > 0) { any = true; grid.appendChild(makeItemTile({ name: '第' + pk.number + '弾 ボックス', image: pk.boxImage }, '所持 ' + nb + ' 個', '開ける', () => openBoxFor(pk))); }
  });
  if (!any) return bagMessage(box, items ? 'パックはありません。' : 'バッグを読み込めませんでした。');
  box.appendChild(grid);
}

// 開けたときに見せるカードの並び順(固定): ユニット → エーススペック → アニマ → スペル → サポート → ウェポン。同じ種類の中はカード番号順
const REVEAL_TYPE_ORDER = ['type_unit', 'type_ace', 'type_anima', 'type_spell', 'type_support', 'type_weapon', 'type_token'];
function revealOrderKey(card) {
  const t = REVEAL_TYPE_ORDER.findIndex(tag => card.tags.includes(tag));
  return (t < 0 ? REVEAL_TYPE_ORDER.length : t) * 100000 + card.number;
}

// 箱を開けて、中のカードを1枚ずつ右へめくっていく演出。「すべてめくる」で最後まで飛ばせる
function playOpenAnimation(item) {
  return new Promise(async resolve => {
    const overlay = $('openAnim'), card = $('oaCard'), deck = $('oaDeck');
    const next = $('oaNext'), boxMain = $('oaBoxMain'), flap = $('oaBoxFlap'), hint = $('oaHint'), count = $('oaCount');
    boxMain.src = flap.src = item.image;
    const ids = [];
    Object.keys(item.cards).forEach(id => { for (let k = 0; k < item.cards[id]; k++) ids.push(id); });
    if (item.ids) {   // カードパック: レアリティの低いほうから、いちばんレアなカードを最後にめくる
      ids.length = 0; ids.push(...item.ids);
      const rank = (id) => RARITIES.indexOf(cardRarity(CARDS.find(c => c.id === id)));
      ids.sort((x, y) => rank(x) - rank(y));
    } else ids.sort((x, y) => revealOrderKey(CARDS.find(c => c.id === x)) - revealOrderKey(CARDS.find(c => c.id === y)));   // 順番は固定
    const fillFront = oaFillFront;
    // カードパック: 引き出されるときから、いちばん上のカード(1枚目)の表が見えている
    deck.textContent = '';
    deck.style.background = item.ids ? 'none' : '';
    deck.style.border = item.ids ? '0' : '';
    deck.style.boxShadow = item.ids ? '0 14px 22px #000a' : '';
    if (item.ids) {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:absolute;left:0;top:0;width:240px;height:336px;transform:scale(0.625);transform-origin:0 0';
      fillFront(wrap, CARDS.find(c => c.id === ids[0]));
      deck.appendChild(wrap);
    }
    deck.style.visibility = 'hidden';   // 切るまでは、パックの中のカードが透けて見えないように隠す
    let skipped = false, waiter = null, exitDir = 1;   // exitDir: めくる向き(1=右、-1=左)
    const click = () => new Promise(r => { waiter = r; });
    const advance = () => { if (waiter) { const w = waiter; waiter = null; w(); } };
    // タップ/クリックでも、指(マウス)を右へスライドしても、次へめくれる。スライド中はカードが指についてくる
    let startX = null, dragDx = 0, swiped = false, locked = false;   // locked: レア演出のあいだは、めくれない
    overlay.onclick = () => { if (locked) return; if (swiped) { swiped = false; return; } exitDir = 1; advance(); };   // クリックは右へめくる
    overlay.onpointerdown = (e) => { if (locked || e.target.closest('#oaSkip')) return; startX = e.clientX; dragDx = 0; };
    overlay.onpointermove = (e) => {
      if (locked || startX === null || !waiter) return;
      dragDx = e.clientX - startX;   // 右にも左にも動かせる
      if (Math.abs(dragDx) > 8) card.style.translate = dragDx + 'px 0';
    };
    overlay.onpointerup = overlay.onpointercancel = () => {
      if (startX === null) return;
      const dx = dragDx;
      startX = null; dragDx = 0;
      if (locked) { card.style.translate = ''; return; }
      if (Math.abs(dx) > 60 && waiter) { swiped = true; exitDir = dx > 0 ? 1 : -1; advance(); }   // ずらしたほうへめくれる
      else card.style.translate = '';
    };
    $('oaSkip').onclick = (e) => { e.stopPropagation(); skipped = true; if (waiter) { const w = waiter; waiter = null; w(); } };
    const anim = (el, frames, opts) => el.animate(frames, Object.assign({ fill: 'forwards' }, opts)).finished.catch(() => null);
    const sleepMs = (ms) => new Promise(r => setTimeout(r, ms));

    // 初期状態
    [boxMain, flap, deck, card, next, $('oaSlit'), $('oaSlash')].forEach(el => el.getAnimations().forEach(a => a.cancel()));
    card.classList.remove('show');
    next.classList.remove('show');
    deck.style.display = '';
    deck.style.zIndex = '';
    $('oaSlit').style.display = '';
    hint.textContent = ''; count.textContent = '';
    $('oaSkip').style.display = 'none';
    [boxMain, flap].forEach(el => el.classList.toggle('oa-ur', !!(item.ids && packHasUR(ids))));   // URが入っているパックは光る
    overlay.classList.remove('hidden');

    // 箱が出てくる → 上のつまみが奥へ折れる → 上が開く → デッキが引き出されて真ん中に来る
    $('oaSlit').getAnimations().forEach(a => a.cancel());
    // パックは縦横の比(2:3)のまま出す。本体と上の部分は、同時に出す(別々に出すと、一瞬上が欠けて見える)
    [boxMain, flap].forEach(el => { el.style.height = item.ids ? '390px' : ''; el.style.top = item.ids ? '57px' : ''; });
    $('oaSlash').style.top = '102px';
    await Promise.all([boxMain, flap].map(el => anim(el, [{ transform: 'scale(0.8)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 400 })));
    await sleepMs(300);
    if (item.ids) {   // カードパック: 自分で、パックの上を横になぞって切る。切れた上の部分が飛ぶ
      hint.textContent = 'パックの上を、横になぞって切る';
      const cutRes = await waitCutSwipe(overlay, () => { const r = boxMain.getBoundingClientRect(); return { left: r.left, right: r.right, cutY: r.top + r.height * 0.12 }; });
      hint.textContent = '';
      const dir = cutRes.dir;
      await anim(flap, [{ transform: 'translate(0,0) rotate(0deg)', opacity: 1 }, { transform: 'translate(' + (dir * 40) + 'px,-14px) rotate(' + (dir * 3) + 'deg)', opacity: 1, offset: 0.25 }, { transform: 'translate(' + (dir * 240) + 'px,-170px) rotate(' + (dir * 28) + 'deg)', opacity: 0 }], { duration: 650, easing: 'ease-in' });
    } else
    await anim(flap, [{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(125deg)' }], { duration: 700, easing: 'ease-in-out' });   // つまみが奥へ折れる
    // つまみが折れたら、デッキを箱の中から上へ引き抜いて、そのまま手前の真ん中へ。箱は下がって消える
    $('oaSlit').style.display = 'none';
    deck.style.visibility = '';
    await anim(deck, [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-230px) scale(1)' }], { duration: 800, easing: 'ease-out' });   // 引き抜く
    await sleepMs(120);
    deck.style.zIndex = 4;
    anim(boxMain, [{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(140px)', opacity: 0 }], { duration: 600 });
    await anim(deck, [{ transform: 'translateY(-230px) scale(1)' }, { transform: 'translateY(-15px) scale(1.6)' }], { duration: 650, easing: 'ease-in-out' });   // 手前に来る
    deck.style.display = 'none';

    // 表向きのまま、1枚ずつめくっていく。めくった下の次のカードも表向きで、少しずれて見える
    $('oaSkip').style.display = '';
    for (let i = 0; i < ids.length && !skipped; i++) {
      fillFront(card, CARDS.find(x => x.id === ids[i]));
      card.getAnimations().forEach(a => a.cancel());
      card.style.translate = '';
      const rk = item.ids ? RARITIES[RARITIES.indexOf(cardRarity(CARDS.find(x => x.id === ids[i])))] : 'C';
      card.classList.remove('rare-SSR', 'rare-UR');
      if ((rk === 'SSR' || rk === 'UR') && !skipped) {   // SSR以上は、特殊演出のあとに、カードが飛び出す
        card.classList.add('show'); hint.textContent = ''; count.textContent = '';   // カードは表示したまま、その上で演出を出す
        locked = true;
        await rareIntro(overlay, rk);
        card.classList.add('rare-' + rk);
        await anim(card, [{ transform: 'scale(1) rotate(0deg)' }, { transform: 'scale(1.12) rotate(1.5deg)', offset: 0.45 }, { transform: 'scale(1) rotate(0deg)' }], { duration: 420, easing: 'ease-out' });
        startX = null; dragDx = 0; card.style.translate = '';
        locked = false;
      }
      card.classList.add('show');
      if (i < ids.length - 1) { fillFront(next, CARDS.find(x => x.id === ids[i + 1])); next.classList.add('show'); }
      else next.classList.remove('show');
      count.textContent = (i + 1) + ' / ' + ids.length;
      hint.textContent = i === ids.length - 1 ? 'クリックで一覧を見る' : 'クリックで右へ(スライドはずらした向きへ)めくる';
      exitDir = 1;
      await click(); if (skipped) break;
      if (i < ids.length - 1) await anim(card, [{ transform: 'translateX(0) rotateZ(0deg)', opacity: 1 }, { transform: 'translateX(' + (exitDir * 520) + 'px) rotateZ(' + (exitDir * 12) + 'deg)', opacity: 0 }], { duration: 300, easing: 'ease-in' });
    }
    overlay.onclick = overlay.onpointerdown = overlay.onpointermove = overlay.onpointerup = overlay.onpointercancel = null;
    card.style.translate = '';
    next.classList.remove('show');
    overlay.classList.add('hidden');
    resolve();
  });
}
// 開けて手に入ったカードを、一覧で見せる(番号順。右の「×4」は枚数)
function showOpenResult(item) {
  return new Promise(resolve => {
    const list = $('openResultList');
    list.textContent = '';
    const byId = (id) => CARDS.find(c => c.id === id);
    let entries;
    if (item.ids && item.ordered) entries = item.ids.map(id => ({ card: byId(id), n: 1 }));   // パック: 引いた順に、左から並べる
    else if (item.byRarity) entries = CARDS.filter(c => item.cards[c.id]).sort((x, y) => RARITIES.indexOf(cardRarity(y)) - RARITIES.indexOf(cardRarity(x)) || x.number - y.number).map(card => ({ card, n: item.cards[card.id] }));   // ボックス: レアリティの高い順
    else entries = CARDS.slice().sort((x, y) => revealOrderKey(x) - revealOrderKey(y)).filter(c => item.cards[c.id]).map(card => ({ card, n: item.cards[card.id] }));
    entries.forEach(({ card, n: count }) => {
      const cell = document.createElement('div');
      cell.className = 'zukan-item';
      const face = document.createElement('div');
      face.className = 'card-face owned';
      face.textContent = card.number;
      paintCard(face, card);
      const name = document.createElement('div');
      name.className = 'zukan-name';
      name.textContent = card.name;
      const n = document.createElement('div');
      n.className = 'open-result-count';
      n.textContent = '×' + count;
      if (count > 1 || !item.ordered) face.appendChild(n);
      if (item.ids || item.byRarity) { const rb = document.createElement('div'); rb.className = 'open-result-rarity r-' + cardRarity(card); rb.textContent = cardRarity(card); face.appendChild(rb); }
      cell.append(face, name);
      list.appendChild(cell);
    });
    $('openResult').classList.remove('hidden');
    $('openResultClose').onclick = () => { $('openResult').classList.add('hidden'); resolve(); };
  });
}
// パック・ボックスの購入と開封を止めておくスイッチ(収録カードの調整が終わったら false にする)
const PACK_MAINTENANCE = false;
// 開封だけを止めるスイッチ(true で開封できなくなる)。購入を止める PACK_MAINTENANCE とは別に切り替えられる
const PACK_OPEN_MAINTENANCE = false;
const PACK_MAINTENANCE_TEXT = '現在収録カード調整中';
// カードパックを1つ開ける: ここで中身を決めて、そのとおりにカードを受け取る
async function openPackFor(pack) {
  if (shopBusy) return;
  if (PACK_OPEN_MAINTENANCE) { await noticeDialog(PACK_MAINTENANCE_TEXT); return; }
  if (!await askDialog('第' + pack.number + '弾 パック を開けますか?', '開ける')) return;
  const rolled = rollPack(pack.number);
  rolled.ids.sort((x, y) => RARITIES.indexOf(cardRarity(CARDS.find(c => c.id === x))) - RARITIES.indexOf(cardRarity(CARDS.find(c => c.id === y))));   // 引く順: レアリティの低いほうから、いちばんレアなカードが最後
  shopBusy = true;
  const result = await window.openBagItem('pack_' + pack.number, rolled.cards, false);
  if (result.ok) {
    await refreshOwnedCards();
    if (window.addDailyProgress) window.addDailyProgress('open', 1);   // デイリーミッション
    await playOpenAnimation({ image: pack.packImage, cards: rolled.cards, ids: rolled.ids, god: rolled.god });
    shopBusy = false;
    await showOpenResult({ cards: rolled.cards, ids: rolled.ids, ordered: true });
  } else {
    shopBusy = false;
    await noticeDialog(result.reason === 'empty' ? 'バッグに入っていません。' : '開けるのに失敗しました。もう一度お試しください。');
  }
  renderBag();
}
// ボックスを開ける: パックをまとめて(PACK_RULES.boxPacks 個ぶん)一気に開封する(中のカードは、そのまま手に入る)
// パックの中に UR が入っているか(切る前に、パックを光らせるため)
const packHasUR = (ids) => (ids || []).some(id => cardRarity(CARDS.find(c => c.id === id)) === 'UR');
async function openBoxFor(pack) {
  if (shopBusy) return;
  if (PACK_OPEN_MAINTENANCE) { await noticeDialog(PACK_MAINTENANCE_TEXT); return; }
  if (!await askDialog('第' + pack.number + '弾 ボックス を開けますか?\n(パック' + PACK_RULES.boxPacks + '個ぶんを、一気に開封します)', '開ける')) return;
  const rolls = [];
  for (let k = 0; k < PACK_RULES.boxPacks; k++) rolls.push(rollPack(pack.number));
  const cards = {};
  rolls.forEach(r => Object.keys(r.cards).forEach(id => { cards[id] = (cards[id] || 0) + r.cards[id]; }));
  shopBusy = true;
  const result = await window.openBagItem('box_' + pack.number, cards, false);
  if (result.ok) {
    await refreshOwnedCards();
    if (window.addDailyProgress) window.addDailyProgress('open', 1);   // デイリーミッション
    await playBoxAnimation(pack, rolls);
    shopBusy = false;
    await showOpenResult({ cards, byRarity: true });
  } else {
    shopBusy = false;
    await noticeDialog(result.reason === 'empty' ? 'バッグに入っていません。' : '開けるのに失敗しました。もう一度お試しください。');
  }
  renderBag();
}
// ボックスの開封演出: 箱が開いて、右半分の5パックを取り出し(箱は左下へ)、中央に1直線に並べて一気に5つ切り、40枚を連続でめくる。
//   そのあと、左半分の5パックでも同じことをして、全部開け終わったら結果へ
// パックの上を、横になぞって切る操作を待つ(PCはマウスのドラッグ、スマホは指のスワイプ)。
//   getTarget(): { left, right, cutY }(切る線の位置)。指に合わせて、白い線が伸びる。十分になぞると切れる。結果 { dir: 1(右へ)/-1(左へ) }
function waitCutSwipe(host, getTarget) {
  return new Promise(resolve => {
    const line = document.createElement('div');
    line.className = 'cut-line';
    document.body.appendChild(line);
    let sx = null;
    const reset = () => { line.style.opacity = 0; sx = null; };
    const down = (e) => {
      if (e.target.closest('button')) return;
      const t = getTarget();
      if (e.clientX < t.left - 40 || e.clientX > t.right + 40 || Math.abs(e.clientY - t.cutY) > 110) return;   // パックの上の部分から始める
      sx = e.clientX;
      try { host.setPointerCapture(e.pointerId); } catch (err) { /* なくてもよい */ }
    };
    const move = (e) => {
      if (sx === null) return;
      const t = getTarget();
      const x1 = Math.min(sx, e.clientX), x2 = Math.max(sx, e.clientX);
      line.style.cssText = 'left:' + x1 + 'px;width:' + (x2 - x1) + 'px;top:' + (t.cutY - 2) + 'px;opacity:1';
      host.__lastX = e.clientX;
    };
    const up = (e) => {
      if (sx === null) return;
      const x = host.__lastX === undefined ? e.clientX : host.__lastX;
      const dx = x - sx;
      if (Math.abs(dx) >= 90) {
        host.removeEventListener('pointerdown', down); host.removeEventListener('pointermove', move); host.removeEventListener('pointerup', up); host.removeEventListener('pointercancel', up);
        line.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).finished.then(() => line.remove());
        host.__lastX = undefined;
        resolve({ dir: dx > 0 ? 1 : -1 });
      } else { reset(); host.__lastX = undefined; }
    };
    host.addEventListener('pointerdown', down); host.addEventListener('pointermove', move); host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
  });
}
function oaFillFront(el, c) {
  el.textContent = '';
  const front = document.createElement('div'); front.className = 'oa-face oa-front';
  front.innerHTML = '<div class="oa-num"></div><div class="oa-name"></div><div class="oa-type"></div>';
  paintCard(front, c);
  front.querySelector('.oa-num').textContent = c.number;
  front.querySelector('.oa-name').textContent = c.name;
  front.querySelector('.oa-type').textContent = { ace: 'エーススペック', anima: 'アニマ', normal: '' }[getCardType(c)];
  if (c.image) { front.textContent = ''; applyCardArt(front, c, true); }   // 絵があるカードは、絵を表示する
  el.append(front);
}
// SSR・UR を引いたときの特殊演出(光が広がって、火花が散る)。UR のほうが豪華で長い
async function rareIntro(host, rarity) {
  const ur = rarity === 'UR';
  const b = document.createElement('div');
  b.className = 'rare-burst r-' + rarity;
  let html = '<div class="rb-glow"></div><div class="rb-rays"></div><div class="rb-ring"></div>' + (ur ? '<div class="rb-ring rb-ring2"></div>' : '');
  for (let k = 0; k < (ur ? 34 : 20); k++) html += '<i style="--a:' + Math.round(k * 360 / (ur ? 34 : 20) + Math.random() * 10) + 'deg;--d:' + Math.round(180 + Math.random() * (ur ? 420 : 300)) + 'px;--t:' + Math.round(700 + Math.random() * 500) + 'ms"></i>';
  b.innerHTML = html;
  host.appendChild(b);
  await new Promise(r => setTimeout(r, ur ? 1400 : 950));
  b.remove();
}
function playBoxAnimation(pack, rolls) {
  return new Promise(async resolve => {
    const ov = document.createElement('div');
    ov.className = 'box-anim';
    ov.innerHTML = '<div class="ba-light"></div><div class="ba-boxwrap"><img class="ba-box" alt=""><div class="ba-inside"></div><div class="ba-lidwrap"><img class="ba-lid" alt=""><div class="ba-lid-back"></div></div></div><div class="ba-swipe hidden"><span class="ba-swipe-arrow">︿</span><span>上にスワイプして開ける</span></div>' +
      '<div class="oa-card oa-next"></div><div class="oa-card"></div><div class="oa-hint ba-hint"></div><div class="oa-count ba-count"></div><div class="ba-flash"></div><button type="button" class="deck-edit-save ba-skip">すべてめくる</button>';
    ov.querySelector('.ba-box').src = ov.querySelector('.ba-lid').src = pack.boxImage;
    ov.querySelector('.ba-skip').style.display = 'none';   // めくる段階になるまで出さない
    // 箱の中: パックが2列(手前と奥)に5つずつ並んでいる
    const inside = ov.querySelector('.ba-inside');
    inside.style.clipPath = 'inset(0 0 12% 0)';   // 沈んだパックが箱の下にはみ出さないように
    inside.style.opacity = 1;   // 中は、最初から描いておく(ふたが開くにつれて、見えてくる)
    // ふたを開けた箱の中: 箱の上の面の四角い形(外のふち・奥の壁・左右の壁・底)を描く。箱の絵(1000x667)と同じ座標
    inside.innerHTML = '<svg class="ba-well" viewBox="0 0 1000 667" preserveAspectRatio="none"><defs>' +
      '<linearGradient id="baBack" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a87e0"/><stop offset="0.55" stop-color="#6c58b8"/><stop offset="1" stop-color="#3b2b78"/></linearGradient>' +
      '<linearGradient id="baFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3a95"/><stop offset="1" stop-color="#7a67c8"/></linearGradient>' +
      '<linearGradient id="baSideL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8571d0"/><stop offset="1" stop-color="#3f2f82"/></linearGradient>' +
      '<linearGradient id="baSideR" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#8571d0"/><stop offset="1" stop-color="#3f2f82"/></linearGradient></defs>' +
      '<polygon points="175,62 825,62 885,392 118,392" fill="#2b1c5e"/>' +
      '<polygon points="175,62 825,62 825,100 175,100" fill="url(#baBack)"/>' +
      '<polygon points="230,100 770,100 812,392 188,392" fill="url(#baFloor)"/>' +
      '<polyline points="230,100 770,100" fill="none" stroke="#2a1d5c" stroke-width="4"/>' +
      '<polygon points="175,62 235,62 188,392 118,392" fill="url(#baSideL)"/>' +
      '<polygon points="825,62 765,62 812,392 885,392" fill="url(#baSideR)"/>' +
      '<polygon points="175,62 825,62 885,392 118,392" fill="none" stroke="#f1eaff" stroke-width="5" stroke-linejoin="round"/></svg>';
    const lieOf = (layer) => 'translateY(' + (20 - layer * 2.5) + 'px) perspective(1200px) rotateX(52deg)';   // 寝かせた状態(全体が見える)
    const minis = [];
    const batches = Math.ceil(rolls.length / 5);   // 5パックずつ取り出す。箱の中は、パックが重なった山が2つ(左右)
    const perSide = Math.ceil(rolls.length / 2);
    for (let k = 0; k < rolls.length; k++) {
      const im = document.createElement('img');
      im.className = 'ba-mini';
      im.src = pack.packImage; im.draggable = false; im.alt = '';
      const layer = k % perSide;   // 上から見えるのは、それぞれ一番上の1パック
      im.style.left = ((k < perSide ? 11.5 : 50) + layer * 0.2) + '%';
      im.style.width = '38.5%';   // 箱に立てて入れたパックの山(奥に重なっているので、見えるのは手前の1パック)
      im.style.bottom = (38 + layer * 0.5) + '%';
      im.style.zIndex = layer;
      im.style.transform = lieOf(layer);
      im.style.transformOrigin = '50% 100%';
      inside.appendChild(im);
      minis.push(im);
    }
    document.body.appendChild(ov);
    const anim = (el, frames, opts) => el.animate(frames, Object.assign({ fill: 'forwards' }, opts)).finished.catch(() => null);
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const boxWrap = ov.querySelector('.ba-boxwrap'), lid = ov.querySelector('.ba-lidwrap'), light = ov.querySelector('.ba-light');
    const flash = ov.querySelector('.ba-flash'), hint = ov.querySelector('.ba-hint'), count = ov.querySelector('.ba-count');
    const cardEl = ov.querySelectorAll('.oa-card')[1], nextEl = ov.querySelectorAll('.oa-card')[0];
    const skipBtn = ov.querySelector('.ba-skip');
    const rankOf = (id) => RARITIES.indexOf(cardRarity(CARDS.find(c => c.id === id)));
    const total = rolls.length * PACK_RULES.size;
    let skipStage = false, waiter = null, exitDir = 1;
    const advance = () => { if (waiter) { const w = waiter; waiter = null; w(); } };
    skipBtn.onclick = (e) => { e.stopPropagation(); skipStage = true; advance(); };
    // 1枚ずつめくる操作: クリックでも、ずらす(スライド)でも、次へ進む
    let startX = null, dragDx = 0, swiped = false, locked = false;   // locked: レア演出のあいだは、めくれない
    ov.onclick = () => { if (locked) return; if (swiped) { swiped = false; return; } exitDir = 1; advance(); };
    ov.onpointerdown = (e) => { if (locked || e.target.closest('.ba-skip')) return; startX = e.clientX; dragDx = 0; };
    ov.onpointermove = (e) => { if (locked || startX === null || !waiter) return; dragDx = e.clientX - startX; if (Math.abs(dragDx) > 8) cardEl.style.translate = dragDx + 'px 0'; };
    ov.onpointerup = ov.onpointercancel = () => {
      if (startX === null) return;
      const dx = dragDx; startX = null; dragDx = 0;
      if (locked) { cardEl.style.translate = ''; return; }
      if (Math.abs(dx) > 60 && waiter) { swiped = true; exitDir = dx > 0 ? 1 : -1; advance(); } else cardEl.style.translate = '';
    };
    const run = async (fn) => { if (!skipStage) await fn(); };
    const park = 'translate(-540px, 320px) scale(0.42)';   // 箱を置いておく左下
    const spot = (i) => ({ x: (i - 2) * 1.5, y: (i - 2) * -1.5 });      // 5パックを、1つに見えるように重ねて中央に集める

    for (let half = 0; half < batches; half++) {   // half: 何回目の5パックか(0から)
      skipStage = false;
      const group = rolls.slice(half * 5, half * 5 + 5);
      if (!group.length) break;
      // 箱を出して(2回目は、左下から真ん中へ戻して)、ふたを開ける
      if (half === 0) {
        await anim(boxWrap, [{ transform: 'translateY(-320px) scale(0.7)', opacity: 0 }, { transform: 'translateY(0) scale(1.05)', opacity: 1 }], { duration: 500, easing: 'cubic-bezier(.3,1.4,.5,1)' });
        // 上へスワイプ(マウスなら上へドラッグ)すると、ふたが開く。途中で離すと、閉じる
        const swipe = ov.querySelector('.ba-swipe');
        swipe.classList.remove('hidden');
        await new Promise(done => {
          let y0 = null;
          const lidAt = (dy) => { const t = Math.max(0, Math.min(1, dy / 150)); lid.style.transform = 'rotateX(' + (-180 * t) + 'deg) scaleY(' + (1 - 0.72 * t) + ')'; };
          let lastY = 0;   // 指を離す/中断されたときは、離した場所の値がないことがあるので、最後に動いた場所を使う
          const down = (e) => { if (e.target.closest('.ba-skip')) return; y0 = lastY = e.clientY; try { ov.setPointerCapture(e.pointerId); } catch (err) { /* なくてもよい */ } };
          const move = (e) => { if (y0 === null) return; lastY = e.clientY; lidAt(y0 - lastY); };
          const up = (e) => {
            if (y0 === null) return;
            const dy = y0 - lastY; y0 = null;
            if (dy >= 90) { ov.removeEventListener('pointerdown', down); ov.removeEventListener('pointermove', move); ov.removeEventListener('pointerup', up); ov.removeEventListener('pointercancel', up); done(); }
            else anim(lid, [{ transform: lid.style.transform || 'rotateX(0deg)', opacity: 1 }, { transform: 'rotateX(0deg)', opacity: 1 }], { duration: 200 }).then(() => { lid.getAnimations().forEach(a => a.cancel()); lid.style.transform = ''; lid.style.opacity = ''; });
          };
          ov.addEventListener('pointerdown', down); ov.addEventListener('pointermove', move); ov.addEventListener('pointerup', up); ov.addEventListener('pointercancel', up);
        });
        swipe.classList.add('hidden');
        // ふたが奥まで開いて、箱の中のパックが見える
        const cur = lid.style.transform || 'rotateX(0deg)';
        lid.style.zIndex = 1;   // 開いたふたは、パックの後ろ(奥)に立つ
        await Promise.all([
          anim(lid, [{ transform: cur }, { transform: 'rotateX(-180deg) scaleY(0.28)' }], { duration: 650, easing: 'cubic-bezier(.2,.8,.3,1.1)' })
        ]);
        // 開ききったら、箱の中に寝ていたパックが、すっと立ち上がる
        await sleep(700);
        inside.style.clipPath = 'none';
        await sleep(200);
      } else {
        await anim(boxWrap, [{ transform: park }, { transform: 'translate(0,0) scale(1.05)' }], { duration: 650, easing: 'ease-in-out' });
      }
      // 右半分(2回目は左半分)の5パックを取り出す → 箱は左下へ
      const sideSign = half === 0 ? 1 : -1;
      const packs = group.map((r) => {
        const w = document.createElement('div');
        w.className = 'ba-pack' + (r.god ? ' god' : '') + (packHasUR(r.ids) ? ' ur' : '');
        w.style.zIndex = 3;
        w.innerHTML = '<div class="ba-card"></div><img class="bottom" alt=""><img class="top" alt=""><div class="ba-slash"></div>';
        w.querySelectorAll('img').forEach(im => { im.src = pack.packImage; im.draggable = false; });
        ov.insertBefore(w, ov.querySelector('.oa-next'));
        return w;
      });
      // 箱の中の手前の列(2回目は奥の列)から、5パックを取り出す。箱の中のパックの位置から飛び出す
      const mineFrom = (half % 2) * perSide + Math.floor(half / 2) * 5;   // 偶数回目は左の山、奇数回目は右の山から、下の5パックずつ
      const mine = minis.slice(mineFrom, mineFrom + group.length);
      const vc = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      const starts = mine.map(m => { const r = m.getBoundingClientRect(); return { x: r.left + r.width / 2 - vc.x, y: r.top + r.height / 2 - vc.y, k: r.width / 110 }; });
      mine.forEach(m => { m.style.visibility = 'hidden'; });
      await run(() => Promise.all([
        ...packs.map((w, i) => {
          const { x, y } = spot(i), st = starts[i];
          return anim(w, [
            { transform: 'translate(' + st.x + 'px,' + st.y + 'px) scale(' + st.k + ')', opacity: 1 },
            { transform: 'translate(' + (st.x + (x - st.x) * 0.3) + 'px,' + (st.y - 190) + 'px) scale(0.95) rotate(' + (i - 2) * 3 + 'deg)', opacity: 1, offset: 0.45 },
            { transform: 'translate(' + x + 'px,' + y + 'px) scale(1.7)', opacity: 1 }
          ], { duration: 900, delay: i * 110, easing: 'ease-out' });
        }),
        anim(boxWrap, [{ transform: 'translate(0,0) scale(1.05)' }, { transform: park }], { duration: 900, delay: 350, easing: 'ease-in-out' })
      ]));
      packs.forEach((w, i) => { const { x, y } = spot(i); w.getAnimations().forEach(a => a.cancel()); w.style.opacity = 1; w.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(1.7)'; });
      boxWrap.getAnimations().forEach(a => a.cancel()); boxWrap.style.transform = park;
      await run(() => sleep(400));
      // 山の上を横になぞると、5パックが一緒に切れる。切れたパックは、画面からなくなる
      hint.textContent = 'パックの上を、横になぞって切る';
      const cutRes = await waitCutSwipe(ov, () => { const r = packs[packs.length - 1].getBoundingClientRect(); return { left: r.left, right: r.right, cutY: r.top + r.height * 0.12 }; });
      hint.textContent = '';
      const dir = cutRes.dir;
      await Promise.all(packs.map((w, i) => anim(w.querySelector('.top'), [{ transform: 'translate(0,0) rotate(0deg)', opacity: 1 }, { transform: 'translate(' + (dir * (90 + i * 14)) + 'px,' + (-80 - i * 10) + 'px) rotate(' + (dir * (24 + i * 4)) + 'deg)', opacity: 0 }], { duration: 480, easing: 'ease-in' })));
      // 「すべてめくる」は、カードの束が手前に出てきてから押せるようにする(下で表示)
      // 山の上のパックから順に、カードを引き出して、1枚ずつめくる(1パックで開けるときと同じ)
      const decks = [];
      group.forEach((r, i) => {
        const ids0 = r.ids.slice().sort((x, y) => rankOf(x) - rankOf(y));
        const d = document.createElement('div');
        d.style.cssText = 'position:absolute;left:50%;top:50%;width:240px;height:336px;margin:-168px 0 0 -120px;z-index:2;border-radius:12px;box-shadow:0 14px 22px #000a;';
        oaFillFront(d, CARDS.find(c => c.id === ids0[0]));
        ov.insertBefore(d, ov.querySelector('.oa-next'));
        decks.push(d);
      });
      const sc = 0.6;
      // 5パックぶんのカードの束を、一気に切り口から引き出す
      await run(() => Promise.all(decks.map((d, i) => {
        const { x, y } = spot(i), ys = y + 10, ye = y - 232;
        d.style.transform = 'translate(' + x + 'px,' + ys + 'px) scale(' + sc + ')';
        return anim(d, [{ transform: 'translate(' + x + 'px,' + ys + 'px) scale(' + sc + ')' }, { transform: 'translate(' + x + 'px,' + ye + 'px) scale(' + sc + ')' }], { duration: 700, delay: i * 40, easing: 'ease-out' });
      })));
      decks.forEach(d => { d.style.zIndex = 7; });
      await run(() => Promise.all(decks.map((d, i) => {
        const { x, y } = spot(i), ye = y - 232;
        return anim(d, [{ transform: 'translate(' + x + 'px,' + ye + 'px) scale(' + sc + ')' }, { transform: 'translate(' + ((i - 2) * 3) + 'px,' + ((i - 2) * -3) + 'px) scale(1)' }], { duration: 520, easing: 'ease-in-out' });
      })));
      skipBtn.style.display = '';
      packs.forEach((w, i) => anim(w, [{ opacity: 1, transform: w.style.transform }, { opacity: 0, transform: w.style.transform + ' translateY(70px)' }], { duration: 380, delay: i * 30 }).then(() => w.remove()));
      for (let pi = packs.length - 1; pi >= 0 && !skipStage; pi--) {
        const r = group[pi];
        const ids = r.ids.slice().sort((x, y) => rankOf(x) - rankOf(y));
        const d = decks[pi];
        for (let k = 0; k < ids.length && !skipStage; k++) {
          oaFillFront(cardEl, CARDS.find(c => c.id === ids[k]));
          cardEl.getAnimations().forEach(a => a.cancel()); cardEl.style.translate = '';
          const rk = cardRarity(CARDS.find(c => c.id === ids[k]));
          cardEl.classList.remove('rare-SSR', 'rare-UR');
          if ((rk === 'SSR' || rk === 'UR') && !skipStage) {   // SSR以上は、特殊演出のあとに、カードが飛び出す
            d.remove();
            cardEl.classList.add('show'); hint.textContent = '';   // カードは表示したまま、その上で演出を出す
            locked = true;
            await rareIntro(ov, rk);
            cardEl.classList.add('rare-' + rk);
            await anim(cardEl, [{ transform: 'scale(1) rotate(0deg)' }, { transform: 'scale(1.12) rotate(1.5deg)', offset: 0.45 }, { transform: 'scale(1) rotate(0deg)' }], { duration: 420, easing: 'ease-out' });
            startX = null; dragDx = 0; cardEl.style.translate = '';
            locked = false;
          }
          cardEl.classList.add('show');
          d.remove();
          if (k < ids.length - 1) { oaFillFront(nextEl, CARDS.find(c => c.id === ids[k + 1])); nextEl.classList.add('show'); } else nextEl.classList.remove('show');
          const lastOfStage = pi === 0 && k === ids.length - 1;
          hint.textContent = lastOfStage ? (half < batches - 1 ? 'クリックで、次の5パックへ' : 'クリックで、結果を見る') : (k === ids.length - 1 ? 'クリックで、次のパックへ' : 'クリックで右へ(スライドはずらした向きへ)めくる');
          exitDir = 1;
          await new Promise(res => { waiter = res; });
          if (skipStage) break;
          if (!lastOfStage) await anim(cardEl, [{ transform: 'translateX(0) rotateZ(0deg)', opacity: 1 }, { transform: 'translateX(' + (exitDir * 520) + 'px) rotateZ(' + (exitDir * 12) + 'deg)', opacity: 0 }], { duration: 300, easing: 'ease-in' });
          if (k === ids.length - 1) { cardEl.classList.remove('show'); nextEl.classList.remove('show'); }
        }
        d.remove();
        if (skipStage) { decks.forEach(x => x.remove()); cardEl.classList.remove('show'); nextEl.classList.remove('show'); }
      }
      decks.forEach(x => x.remove());
      packs.forEach(w => w.remove());
      skipBtn.style.display = 'none';
      cardEl.classList.remove('show'); nextEl.classList.remove('show'); cardEl.style.translate = '';
      hint.textContent = '';
    }
    await anim(flash, [{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-in' });
    ov.remove();
    resolve();
  });
}
async function openBagItemFor(item) {
  if (shopBusy) return;
  if (!await askDialog(item.name + ' を開けますか?', '開ける')) return;
  shopBusy = true;
  const result = await window.openBagItem(item.id, item.cards, !!item.recipe);
  if (result.ok) {
    await refreshOwnedCards();
    await playOpenAnimation(item);
    shopBusy = false;
    await showOpenResult(item);
  } else {
    shopBusy = false;
    await noticeDialog(result.reason === 'empty' ? 'バッグに入っていません。' : '開けるのに失敗しました。もう一度お試しください。');
  }
  renderBag();
}
$('closeBag').addEventListener('click', () => $('bagScreen').classList.add('hidden'));

// カードパックの一覧(左のボタン)を表示し、選んだものだけ枠を金色にする
function renderPackList() {
  const list = $('packList');
  list.textContent = '';
  PACKS.forEach(pack => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pack-button';
    button.setAttribute('aria-label', '第' + pack.number + '弾');
    if (pack.icon) {   // 弾のボタン: 名前、テーマ、小さなパックの絵、「発売中」の札
      button.classList.add('has-icon');
      const mkd = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };
      const info = mkd('div', 'pb-info');
      info.append(mkd('div', 'pb-eyebrow', pack.eyebrow || 'BOOSTER'), mkd('div', 'pb-title', '第 ' + pack.number + ' 弾'), mkd('div', 'pb-theme', pack.theme || ''));
      const icon = document.createElement('img');
      icon.className = 'pb-pack'; icon.src = pack.icon; icon.alt = ''; icon.draggable = false;
      button.append(info, icon, mkd('span', 'pb-badge', pack.selling ? '発売中' : '準備中'), mkd('span', 'pb-star', '✦'));
    }
    button.addEventListener('click', () => {
      list.querySelectorAll('.pack-button').forEach(b => b.classList.toggle('active', b === button));
      renderPackDetail(pack);
    });
    list.appendChild(button);
  });
  const first = list.querySelector('.pack-button');
  if (first) first.click();   // 開いたときは、いちばん上の弾の宣伝画面を見せる
}

// 右のわく: 選んだ弾の宣伝画面(パックと箱の絵、キャッチコピー、買うボタン)
// 排出率の説明文
function packRatesText(pack) {
  const R = PACK_RULES;
  const cards = packCards(pack.number).slice().sort((x, y) => x.number - y.number);
  const out = ['第' + pack.number + '弾 排出率'];
  ['UR', 'SSR', 'SR', 'R', 'C'].forEach(k => {
    const names = cards.filter(c => cardRarity(c) === k).map(c => c.name);
    out.push('\n' + k + ' ' + R.normal[k] + '%\n' + (names.length ? names.join('\n') : '(収録なし)'));
  });
  return out.join('\n');
}

// パック(ボックスは、そのパックをまとめたもの)を買って、バッグに入れる
async function buyPack(pack, count, price) {
  if (shopBusy) return;
  if (PACK_MAINTENANCE) { await noticeDialog(PACK_MAINTENANCE_TEXT); return; }
  if (!window.purchaseShopItem) { await noticeDialog('ログインが終わっていないため、まだ買えません。'); return; }
  const gems = Number(document.querySelector('.gem-count').textContent) || 0;
  let n = count;
  if (count === 1) {
    const max = Math.max(1, Math.min(99, Math.floor(gems / price)));
    n = await askDialog('第' + pack.number + '弾 パック を買いますか?', '購入する', 'やめる', { max, unitPrice: price });
    if (!n) return;
  } else if (!await askDialog('第' + pack.number + '弾 ボックス(パック' + count + '個)を ' + price + ' 夢晶石で買いますか?', '購入する', 'やめる')) return;
  shopBusy = true;
  const isBox = count > 1;
  const result = await window.purchaseShopItem((isBox ? 'box_' : 'pack_') + pack.number, isBox ? price : PACK_RULES.price, false, n === count && isBox ? 1 : n, false);
  shopBusy = false;
  if (result.ok) await noticeDialog('第' + pack.number + '弾 ' + (isBox ? 'ボックス' : 'パック' + n + '個') + 'を購入しました!バッグに入れました。バッグの「パック」から開けられます。');
  else await noticeDialog({ gems: '夢晶石が足りません。', login: 'ログインが終わっていないため、まだ買えません。' }[result.reason] || '購入に失敗しました。もう一度お試しください。');
}
function renderPackDetail(pack) {
  const box = $('packDetail');
  box.textContent = '';
  if (!pack.packImage) {
    const soon = document.createElement('div');
    soon.className = 'shop-item-note';
    soon.style.padding = '18px';
    soon.textContent = '第' + pack.number + '弾は、まだ準備中です。';
    box.appendChild(soon);
    return;
  }
  const promo = document.createElement('div');
  promo.className = 'pack-promo';
  const mk = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };
  const img = (cls, src, alt) => { const e = document.createElement('img'); e.className = cls; e.src = src; e.alt = alt; e.draggable = false; return e; };
  // 左: 弾の名前と説明。右: パックとボックス(ふきだしの札つき)
  const text = mk('div', 'pp-text');
  text.append(mk('div', 'pp-eyebrow', '✧ ' + (pack.eyebrow || 'BOOSTER') + ' ✧'), mk('div', 'pp-en', pack.en || ''), mk('div', 'pp-title', pack.name), mk('div', 'pp-kind', pack.kind || 'ブースターパック'));
  const desc = mk('div', 'pp-desc');
  (pack.lines || []).forEach(t => desc.appendChild(mk('div', '', t)));
  text.appendChild(desc);
  if (pack.theme) { const pill = mk('div', 'pp-pill'); pill.append(mk('b', '', String(pack.number).padStart(2, '0')), document.createTextNode(pack.theme)); text.appendChild(pill); }
  text.appendChild(mk('div', 'pp-count', '収録カード ' + packCards(pack.number).length + '種'));
  const visual = mk('div', 'pp-visual');
  const packImg = img('pp-pack', pack.icon || pack.packImage, pack.name + ' パック');
  const boxImg = img('pp-box', pack.boxIcon || pack.boxImage, pack.name + ' ボックス');
  visual.append(mk('div', 'pp-ring'), boxImg, packImg, mk('span', 'pp-badge pp-badge-pack', '1 PACK'), mk('span', 'pp-badge pp-badge-box', PACK_RULES.boxPacks + ' PACKS'));
  ['s1', 's2', 's3', 's4'].forEach(k => visual.appendChild(mk('span', 'pp-star ' + k, '✦')));
  const banner = mk('div', 'pp-banner');
  banner.append(text, visual);
  banner.appendChild(mk('div', 'pp-ribbon', 'YOUR STORY BEGINS HERE'));
  const foot = mk('div', 'pack-promo-foot');
  const gemHtml = (n) => '<img class="gem-icon" src="images/gem.png" alt="">' + n;
  [['パックを買う', PACK_RULES.price, 1], ['ボックスを買う', PACK_RULES.boxPrice, PACK_RULES.boxPacks]].forEach(([label, price, count]) => {
    const b = mk('button', 'shop-buy pack-promo-buy');
    b.type = 'button';
    if (pack.selling) { b.append(document.createTextNode(label + ' ')); const g = document.createElement('span'); g.innerHTML = gemHtml(price); g.style.display = 'inline-flex'; g.style.alignItems = 'center'; g.style.gap = '4px'; b.appendChild(g); b.addEventListener('click', () => buyPack(pack, count, price)); }
    else { b.textContent = label.split('(')[0].replace('を買う', '') + ' 発売準備中'; b.disabled = true; }
    if (PACK_MAINTENANCE) { b.disabled = true; b.classList.add('maint'); }
    foot.appendChild(b);
  });
  if (PACK_MAINTENANCE) foot.appendChild(mk('div', 'pack-maint-note', PACK_MAINTENANCE_TEXT));
  const rates = mk('button', 'pack-promo-rates', '排出率を見る');
  rates.type = 'button';
  rates.addEventListener('click', () => { const p = noticeDialog(packRatesText(pack)); $('dialogMessage').classList.add('left'); return p; });
  foot.appendChild(rates);
  promo.append(banner, foot);
  box.appendChild(promo);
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
// 52枚そろったデッキだけが選べる
let selectedCurrentDeckId = null;
let currentDeckStatuses = {}; // デッキ番号 -> getDeckStatus の結果

// 選択中のデッキを金枠にし、52枚そろっていないデッキは選べないようにする
function showCurrentDeck(deckId) {
  selectedCurrentDeckId = deckId;
  document.querySelectorAll('.current-deck-option').forEach(button => {
    const id = button.dataset.deckId;
    const status = currentDeckStatuses[id];
    const selected = id === deckId;
    button.classList.toggle('selected', selected);
    const incomplete = !!status && !status.complete;
    button.disabled = incomplete && !selected;
    let text = '';
    if (status) text = status.total + '/' + DECK_TOTAL + '枚';
    if (selected) text = '使用中' + (incomplete ? '(未完成 ' + text + ')' : '');
    else if (incomplete) text += '(未完成)';
    button.querySelector('.current-deck-status').textContent = text;
  });
}

async function openCurrentDeck() {
  const message = $('currentDeckMessage');
  message.textContent = '';
  currentDeckStatuses = {};
  $('currentDeckModal').classList.remove('hidden');
  await loadDeckList();
  const options = document.querySelector('.current-deck-options');
  options.textContent = '';
  deckList.forEach(deck => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'current-deck-option';
    button.dataset.deckId = deck.id;
    button.innerHTML = '<span class="current-deck-name"></span><span class="current-deck-status"></span>';
    button.querySelector('.current-deck-name').textContent = deck.name;
    button.addEventListener('click', () => chooseCurrentDeck(deck.id));
    options.appendChild(button);
  });
  showCurrentDeck(null);
  const saved = await window.getCurrentDeckId();
  if (saved === null) {
    message.textContent = 'ログイン処理中です。少し待ってから、もう一度開いてください。';
    return;
  }
  for (const deck of deckList) {
    currentDeckStatuses[deck.id] = getDeckStatus(await window.getDeck(deck.id));
  }
  showCurrentDeck(saved);
  message.textContent = currentDeckStatuses[saved] && currentDeckStatuses[saved].complete
    ? '52枚そろったデッキだけ選べます。'
    : '現在の編成が52枚そろっていません。52枚そろったデッキを選んでください。';
}

async function chooseCurrentDeck(deckId) {
  const message = $('currentDeckMessage');
  if (deckId === selectedCurrentDeckId) return;
  const status = currentDeckStatuses[deckId];
  if (!status || !status.complete) {
    message.textContent = '52枚そろったデッキだけ選べます。';
    return;
  }
  const before = selectedCurrentDeckId;
  showCurrentDeck(deckId);
  message.textContent = '';
  const saved = await window.setCurrentDeckId(deckId);
  if (!saved) {
    showCurrentDeck(before);
    message.textContent = '保存に失敗しました。もう一度お試しください。';
  }
}

$('closeCurrentDeck').addEventListener('click', () => {
  $('currentDeckModal').classList.add('hidden');
});

// マッチに行けるか: 現在の編成が52枚そろっているかを調べる
// 結果は { ok: true } または { ok: false, message: 画面に出す文 }
async function checkCurrentDeckReady() {
  const deckId = await window.getCurrentDeckId();
  if (deckId === null) {
    return { ok: false, message: 'ログイン処理中です。少し待ってから、もう一度お試しください。' };
  }
  const status = getDeckStatus(await window.getDeck(deckId));
  if (status.complete) return { ok: true };
  if (!status.evolveOk && status.total === DECK_TOTAL) {
    return { ok: false, message: '現在の編成(' + deckName(deckId) + ')に、エーススペックの進化前ユニット「' + status.evolveName + '」が入っていません。' };
  }
  return {
    ok: false,
    message: '現在の編成(' + deckName(deckId) + ')が' + DECK_TOTAL + '枚そろっていません。'
      + '(通常 ' + status.normal + '/' + DECK_RULES.normalCount
      + '、エーススペック ' + status.ace + '/' + DECK_RULES.aceCount
      + '、アニマ ' + status.anima + '/' + DECK_RULES.animaCount + ')'
      + '「編成」でデッキを完成させてください。'
  };
}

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

let tagFilterBackup = null;   // 開いたときの選び方(右上の✕で閉じたら、ここへ戻す)
function openTagFilter(target) {
  tagFilterTarget = target;
  tagFilterBackup = new Set(tagFilters[target]);
  renderTagFilterBody();
  $('cardFilterModal').classList.remove('hidden');
}
// 「探す」: 選んだ内容を保存して、画面を戻す(一覧は、選んだ内容でしぼりこまれたまま)
$('applyCardFilter').addEventListener('click', () => {
  tagFilterBackup = null;
  $('cardFilterModal').classList.add('hidden');
});
// 右上の✕: 変更を保存せずに、開く前の状態へ戻して閉じる
$('closeCardFilter').addEventListener('click', () => {
  if (tagFilterBackup) {
    tagFilters[tagFilterTarget] = tagFilterBackup;
    tagFilterBackup = null;
    tagFilterRenderers[tagFilterTarget]();
    $(tagFilterButtons[tagFilterTarget]).classList.toggle('active', tagFilters[tagFilterTarget].size > 0);
  }
  $('cardFilterModal').classList.add('hidden');
});

$('resetCardFilter').addEventListener('click', () => {
  tagFilters[tagFilterTarget].clear();
  onTagFilterChanged();
});

// ===== Googleアカウントの登録・ログイン・ログアウト(マイページ) =====
const ACCOUNT_ERROR_MESSAGES = {
  'auth/credential-already-in-use': 'このGoogleアカウントは、すでに登録されています。「Googleでログイン」を使ってください。',
  'auth/email-already-in-use': 'このGoogleアカウントは、すでに登録されています。「Googleでログイン」を使ってください。',
  'not-registered': 'このGoogleアカウントは、まだ登録されていません。先に、いまのゲストのデータを「Googleで登録」してください。',
  'auth/popup-closed-by-user': '中止しました。',
  'auth/cancelled-popup-request': '中止しました。',
  'auth/popup-blocked': 'ポップアップがブロックされました。ブラウザの設定で許可してから、もう一度お試しください。',
  'auth/operation-not-allowed': 'Googleでのログインが、まだ有効になっていません(Firebaseの設定が必要です)。',
  'auth/unauthorized-domain': 'このサイトのドメインが、Firebaseの承認済みドメインに登録されていません。',
  'not-ready': 'ログイン処理中です。少し待ってから、もう一度お試しください。'
};

function accountErrorMessage(reason, fallback) {
  return ACCOUNT_ERROR_MESSAGES[reason] || fallback;
}

function setAccountMessage(text, success) {
  const message = $('accountLinkMessage');
  message.textContent = text;
  message.classList.toggle('success', !!success);
}

function setAccountButtonsDisabled(disabled) {
  ['linkGoogleAccount', 'loginGoogleAccount', 'logoutAccount'].forEach(id => {
    $(id).disabled = disabled;
  });
}

// 確認画面を出して、OKなら true、キャンセルなら false を返す
function askConfirm(message, okLabel) {
  return new Promise(resolve => {
    $('confirmMessage').textContent = message;
    $('confirmOk').textContent = okLabel || 'OK';
    $('confirmModal').classList.remove('hidden');
    const finish = (answer) => {
      $('confirmModal').classList.add('hidden');
      $('confirmOk').onclick = null;
      $('confirmCancel').onclick = null;
      resolve(answer);
    };
    $('confirmOk').onclick = () => finish(true);
    $('confirmCancel').onclick = () => finish(false);
  });
}

// アカウントの状態に合わせて、マイページの表示を更新する
//   ゲスト    : 「Googleで登録」と「Googleでログイン」を出す
//   登録済み  : 「ログアウト」を出す(ゲストがログアウトすると、データに戻れなくなるので出さない)
function updateAccountLinkView() {
  const info = window.getAccountLinkInfo ? window.getAccountLinkInfo() : null;
  const status = $('accountLinkStatus');
  setAccountMessage('', false);
  if (!info) {
    status.textContent = 'ログイン処理中です…';
    $('accountGuestActions').classList.remove('hidden');
    $('logoutAccount').classList.add('hidden');
    setAccountButtonsDisabled(true);
    return;
  }
  setAccountButtonsDisabled(false);
  if (info.linked) {
    status.textContent = 'Googleアカウントでログイン中' + (info.email ? '(' + info.email + ')' : '');
    $('accountGuestActions').classList.add('hidden');
    $('logoutAccount').classList.remove('hidden');
    return;
  }
  status.textContent = 'ゲストアカウント(未登録)';
  $('accountGuestActions').classList.remove('hidden');
  $('logoutAccount').classList.add('hidden');
}

// 登録: いまのゲストのデータを引き継いで、Googleアカウントに登録する
$('linkGoogleAccount').addEventListener('click', async () => {
  setAccountMessage('', false);
  setAccountButtonsDisabled(true);
  const result = await window.linkGoogleAccount();
  if (result.ok || result.reason === 'auth/provider-already-linked') {
    updateAccountLinkView();
    setAccountMessage('Googleアカウントに登録しました。', true);
    return;
  }
  setAccountButtonsDisabled(false);
  setAccountMessage(accountErrorMessage(result.reason, '登録に失敗しました。もう一度お試しください。'), false);
});

// ログイン: 登録済みのGoogleアカウントに切り替える(いまのゲストのデータは消える)
$('loginGoogleAccount').addEventListener('click', async () => {
  setAccountMessage('', false);
  setAccountButtonsDisabled(true);
  const check = await window.startGoogleLogin();
  if (!check.ok) {
    setAccountButtonsDisabled(false);
    setAccountMessage(accountErrorMessage(check.reason, 'ログインに失敗しました。もう一度お試しください。'), false);
    return;
  }
  const agreed = await askConfirm(
    'Googleアカウント(' + check.email + ')でログインします。\nいまのゲストのデータは消えて、元に戻せません。\nよろしいですか?',
    'ログインする'
  );
  if (!agreed) {
    window.cancelGoogleLogin();
    setAccountButtonsDisabled(false);
    return;
  }
  const done = await window.finishGoogleLogin();
  if (!done.ok) {
    setAccountButtonsDisabled(false);
    setAccountMessage(accountErrorMessage(done.reason, 'ログインに失敗しました。もう一度お試しください。'), false);
    return;
  }
  location.reload(); // 切り替えたアカウントのデータで、ゲームを読み込み直す
});

// ログアウト: 次に開いたときは、新しいゲストとして始まる
$('logoutAccount').addEventListener('click', async () => {
  setAccountMessage('', false);
  const agreed = await askConfirm('ログアウトします。\n次に開いたときは、新しいゲストとして始まります。\nよろしいですか?', 'ログアウトする');
  if (!agreed) return;
  setAccountButtonsDisabled(true);
  const result = await window.logoutAccount();
  if (!result.ok) {
    setAccountButtonsDisabled(false);
    setAccountMessage('ログアウトに失敗しました。もう一度お試しください。', false);
    return;
  }
  location.reload();
});

// ===== チュートリアル =====
function openTutorialIntro() { $('tutTypes').classList.remove('hidden'); }
$('tutCancel').addEventListener('click', () => $('tutTypes').classList.add('hidden'));
$('tutStart').addEventListener('click', () => {
  $('tutTypes').classList.add('hidden');
  if (window.startTutorialBattle) window.startTutorialBattle();
});
// 初めてログインしたときだけ、チュートリアルをすすめる(始めても断っても、もう聞かない)
async function offerTutorialFirstTime() {
  if (!window.getTutorialDone) return;
  const done = await window.getTutorialDone();
  if (done !== false) return;   // 済み、または状態がわからないときは出さない
  await window.setTutorialDone();
  const yes = await askDialog('はじめての方へ。チュートリアルで、遊び方を練習しますか?\n(あとから「対戦」→「チュートリアル」でも見られます)', 'はじめる', 'あとで');
  if (yes) openTutorialIntro();
}
{
  let tries = 0;
  const timer = setInterval(() => {
    if (++tries > 60) { clearInterval(timer); return; }
    if (!window.firebaseAuthReady || !window.getTutorialDone) return;
    clearInterval(timer);
    setTimeout(offerTutorialFirstTime, 2500);   // プレイヤーの登録が終わるのを少し待つ
  }, 500);
}

// 通知の赤い丸: メールのボタンと、フレンドのボタンの右上に出す
function setBadge(name, on) {
  const btn = document.querySelector('[data-placeholder="' + name + '"]');
  if (!btn) return;
  let dot = btn.querySelector('.notify-dot');
  if (!dot) { dot = document.createElement('span'); dot.className = 'notify-dot'; btn.appendChild(dot); }
  dot.classList.toggle('hidden', !on);
}
{
  let tries = 0;
  const timer = setInterval(() => {
    if (++tries > 60) { clearInterval(timer); return; }
    if (!window.firebaseAuthReady || !window.watchNotifications) return;
    clearInterval(timer);
    window.watchNotifications(({ mail, requests }) => { setBadge('メール', mail > 0); setBadge('フレンド', requests > 0); });
    refreshOwnedCards().then(refreshLoreBadge);   // 受け取っていない設定の報酬があれば、図鑑に赤い丸
  }, 500);
}

window.refreshMissionBadge = refreshMissionBadge;   // バトルを閉じたとき(battle.js)にも呼ぶ
// ミッションの赤い丸: 起動時・1分ごと・画面に戻ってきたとき(バトルのあとなど)に確かめる
{
  let tries = 0;
  const timer = setInterval(() => {
    if (++tries > 60) { clearInterval(timer); return; }
    if (!window.firebaseAuthReady || !window.currentUserId) return;
    clearInterval(timer);
    refreshMissionBadge();
  }, 500);
  setInterval(refreshMissionBadge, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshMissionBadge(); });
  window.addEventListener('focus', refreshMissionBadge);
}

// ===== CPU戦 =====
let cpuLevel = 'three', cpuDeck = 'random';
let cpuMyDeckId = null;
function cpuDeckName() {
  if (cpuDeck === 'random') return 'ランダム';
  if (cpuDeck.startsWith('my:')) return 'マイデッキ: ' + deckName(cpuDeck.slice(3));
  const d = CPU_DECKS.find(x => x.id === cpuDeck);
  return d ? d.name : 'ランダム';
}
// CPUのデッキの中身(見るだけ): 種類ごとに、カード名と枚数を並べる
function cpuDeckContents(d) {
  const order = [['ace', 'エーススペック'], ['anima', 'アニマ'], ['unit', 'ユニット'], ['spell', 'スペル'], ['support', 'サポート'], ['weapon', 'ウェポン']];
  const kindOf = (c) => { const t = getCardType(c); if (t === 'ace') return 'ace'; if (t === 'anima') return 'anima'; const g = (k) => (c.tags || []).includes(k); return g('type_unit') ? 'unit' : g('type_spell') ? 'spell' : g('type_support') ? 'support' : 'weapon'; };
  const groups = {};
  Object.keys(d.cards).forEach(id => { const c = CARDS.find(x => x.id === id); if (c) (groups[kindOf(c)] = groups[kindOf(c)] || []).push(c.name + ' ×' + d.cards[id]); });
  const total = Object.keys(d.cards).reduce((n, id) => n + d.cards[id], 0);
  const lines = [d.name + '(' + total + '枚)'];
  order.forEach(([k, label]) => { if (groups[k]) { lines.push('\n【' + label + '】'); groups[k].forEach(t => lines.push(t)); } });
  const p = noticeDialog(lines.join('\n'));
  $('dialogMessage').classList.add('left');
  return p;
}
// 相手のデッキを選ぶ画面: 「CPUデッキ」と「マイデッキ」。マイデッキは、自分が使う編成だけ暗くして選べない(ほかの編成は、CPUに貸し出せる)
let cpuPickerTab = 'cpu';
async function openCpuDeckPicker() {
  $('cpuDeckPicker').classList.remove('hidden');
  await renderCpuPicker();
}
async function renderCpuPicker() {
  const box = $('cpuPickerList'), msg = $('cpuPickerMessage');
  document.querySelectorAll('[data-cpu-tab]').forEach(t => t.classList.toggle('active', t.dataset.cpuTab === cpuPickerTab));
  box.textContent = '';
  msg.textContent = '';
  const add = (name, active, disabled, note, onPick, ids) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cpu-pick' + (active ? ' active' : '') + (disabled ? ' disabled' : '');
    const art = document.createElement('span'); art.className = 'cd-art';
    const t = document.createElement('span'); t.textContent = name + (note ? '(' + note + ')' : '');
    b.append(art, t);
    b.addEventListener('click', () => { if (disabled) { msg.textContent = note || ''; return; } onPick(); });
    box.appendChild(b);
    const ace = (ids || []).map(id => CARDS.find(c => c.id === id)).find(c => c && getCardType(c) === 'ace');
    if (ace && ace.image) art.style.backgroundImage = 'url("' + ace.image + '")'; else art.textContent = ids ? '' : '?';
    return b;
  };
  const pick = (value) => { cpuDeck = value; $('cpuDeckPicker').classList.add('hidden'); renderCpuChoices(); };
  if (cpuPickerTab === 'cpu') {
    add('ランダム', cpuDeck === 'random', false, '', () => pick('random'), null);
    CPU_DECKS.forEach(d => {   // CPUのデッキは、中身を見るだけ(編集はできない)
      const b = add(d.name, cpuDeck === d.id, false, '', () => pick(d.id), Object.keys(d.cards));
      const view = document.createElement('span');
      view.className = 'cpu-view';
      view.textContent = '中身を見る';
      view.addEventListener('click', (e) => { e.stopPropagation(); cpuDeckContents(d); });
      b.appendChild(view);
    });
  } else {
    await loadDeckList();
    for (const d of deckList) {
      const ids = window.getDeck ? await window.getDeck(d.id) : [];
      const st = getDeckStatus(ids);
      const mine = String(d.id) === String(cpuMyDeckId);
      add(d.name, cpuDeck === 'my:' + d.id, mine || !st.complete, mine ? 'あなたが使う編成' : !st.complete ? '52枚そろっていません' : '', () => pick('my:' + d.id), ids);
    }
    if (!deckList.length) msg.textContent = '編成がありません。';
  }
}
document.querySelectorAll('[data-cpu-tab]').forEach(t => t.addEventListener('click', () => { cpuPickerTab = t.dataset.cpuTab; renderCpuPicker(); }));
$('closeCpuDeckPicker').addEventListener('click', () => $('cpuDeckPicker').classList.add('hidden'));
async function renderCpuChoices() {
  const mkEl = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  // 強さ: Lv.1〜5 のボタン
  const lv = $('cpuLevels'); lv.textContent = '';
  CPU_LEVELS.forEach(l => {
    const b = mkEl('button', 'cpu-lv' + (l.id === cpuLevel ? ' active' : ''), l.name);
    b.type = 'button';
    if (l.reward > 0 && cpuDone[l.id]) b.appendChild(mkEl('small', '', '獲得済'));
    b.addEventListener('click', () => { cpuLevel = l.id; renderCpuChoices(); });
    lv.appendChild(b);
  });
  // 相手のデッキ: いま設定している1つだけ表示。押すと、選ぶ画面が開く
  const dk = $('cpuDecks'); dk.textContent = '';
  const oppBtn = mkEl('button', 'cpu-pick active');
  oppBtn.type = 'button';
  oppBtn.textContent = cpuDeckName() + '  ›';
  oppBtn.addEventListener('click', openCpuDeckPicker);
  dk.appendChild(oppBtn);
  const cur = CPU_LEVELS.find(l => l.id === cpuLevel);
  $('cpuReward').textContent = cur.reward === 0 ? cur.name + ' は、勝っても報酬はありません。' : cpuDone[cpuLevel] ? cur.name + ' の報酬は、今日はもう受け取りました(1日1回)。' : cur.name + ' に勝つと、夢晶石を' + cur.reward + '個もらえます(1日1回)。';
  await renderCpuMyDecks();
}
// 右側: 自分の編成を選ぶ(選んだ編成で対戦する)
async function renderCpuMyDecks() {
  const box = $('cpuMyDecks');
  await loadDeckList();
  if (cpuMyDeckId === null && window.getCurrentDeckId) cpuMyDeckId = await window.getCurrentDeckId();
  box.textContent = '';
  if (!deckList.length) { box.textContent = '編成がありません。'; return; }
  deckList.forEach(d => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cpu-pick cpu-mydeck' + (String(d.id) === String(cpuMyDeckId) ? ' active' : '');
    const art = document.createElement('span');
    art.className = 'cd-art';
    const name = document.createElement('span');
    name.textContent = d.name;
    b.append(art, name);
    b.addEventListener('click', async () => {
      cpuMyDeckId = d.id;
      if (cpuDeck === 'my:' + d.id) cpuDeck = 'random';   // 自分が使う編成は、CPUには貸せない
      if (window.setCurrentDeckId) await window.setCurrentDeckId(d.id);
      renderCpuChoices();
    });
    box.appendChild(b);
    if (window.getDeck) window.getDeck(d.id).then(ids => {   // 編成のエーススペックの絵を飾る
      const ace = (ids || []).map(id => CARDS.find(c => c.id === id)).find(c => c && getCardType(c) === 'ace');
      if (ace && ace.image) art.style.backgroundImage = 'url("' + ace.image + '")';
      else art.textContent = ace ? ace.name.slice(0, 1) : '';
    });
  });
}
let cpuDone = {};
async function openCpuScreen() {
  cpuDone = {}; cpuMyDeckId = null; cpuPickerTab = 'cpu';
  $('cpuMessage').textContent = '';
  $('cpuScreen').classList.remove('hidden');
  renderCpuChoices();
  if (window.getCpuRewardsToday) { cpuDone = await window.getCpuRewardsToday(); renderCpuChoices(); }
}
$('closeCpu').addEventListener('click', () => $('cpuScreen').classList.add('hidden'));
$('cpuStart').addEventListener('click', async () => {
  const deckId = cpuMyDeckId !== null ? cpuMyDeckId : await window.getCurrentDeckId();
  const myIds = deckId === null ? [] : await window.getDeck(deckId);
  $('cpuScreen').classList.add('hidden');
  await loadDeckList();
  const sleeve = ((deckList.find(d => d.id === String(deckId)) || {}).sleeve) || null;   // 選んだ編成に設定されたスリーブ
  let oppIds = null;
  if (cpuDeck.startsWith('my:') && window.getDeck) oppIds = await window.getDeck(cpuDeck.slice(3));   // 貸し出した自分の編成を、CPUが使う
  if (window.startCpuBattle) window.startCpuBattle({ level: cpuLevel, cpuDeck, oppIds, myIds, sleeve });
});


// ===== ルームマッチ(対戦ロビー風) =====
// 一覧・作成・合言葉で入る → ルームの中(待機枠2つ / あいことば / メンバー / 現在の編成 / 解散)
let roomUnsubList = null, roomUnsub = null, roomCur = null;   // roomCur = { id, password }
let roomLast = null, roomShownPlaying = false;
const roomMsg = (t) => { $('roomMessage').textContent = t || ''; };
const roomShow = (inside) => { $('roomLobby').classList.toggle('hidden', inside); $('roomInside').classList.toggle('hidden', !inside); };

function openRoomScreen() {
  roomMsg('');
  $('roomScreen').classList.remove('hidden');
  if (roomCur) { roomShow(true); return; }
  roomShow(false);
  if (roomUnsubList) roomUnsubList();
  $('roomList').textContent = '読み込み中…';
  roomPromptClose();
  roomUnsubList = window.roomWatchList ? window.roomWatchList(renderRoomList) : null;
}
function closeRoomScreen() {
  $('roomScreen').classList.add('hidden');
  if (!roomCur && roomUnsubList) { roomUnsubList(); roomUnsubList = null; }
}
$('closeRoom').addEventListener('click', async () => {
  // ルームの中にいるときは、画面を閉じるだけでは出ないので、確認してから出る
  if (roomCur && !(await askDialog('ルームから出ますか?' + (roomIsHost() ? '\n(作った人が出ると、ルームは解散します)' : ''), '出る', 'やめる'))) return;
  if (roomCur) await exitRoom();
  closeRoomScreen();
});
function renderRoomList(list) {
  const box = $('roomList');
  box.textContent = '';
  if (list === null) { box.textContent = 'ルーム一覧を取得できませんでした。'; return; }
  if (!list.length) { const p = document.createElement('p'); p.className = 'mail-empty'; p.textContent = '募集中のルームはありません。'; box.appendChild(p); return; }
  list.forEach(r => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'room-item';
    const name = document.createElement('span');
    name.className = 'room-item-name';
    name.textContent = (r.hasPassword ? '🔒 ' : '') + r.creatorName + ' のルーム';
    const host = document.createElement('small');
    host.className = 'room-item-host';
    host.textContent = r.hasPassword ? 'あいことばが必要です' : '誰でも入れます';
    name.appendChild(host);
    const cnt = document.createElement('span');
    cnt.className = 'room-item-count';
    cnt.textContent = r.count + '人 / バトル枠 ' + r.slots + '/2';
    b.append(name, cnt);
    b.addEventListener('click', async () => {
      const check = await checkCurrentDeckReady();
      if (!check.ok) { roomMsg(check.message); return; }
      roomMsg('');
      if (r.hasPassword) { roomPromptOpen(r); return; }
      const res = await window.roomJoin(r.id, '');
      if (!res.ok) { roomMsg(res.reason); return; }
      enterRoom(r.id, '');
    });
    box.appendChild(b);
  });
}
$('createRoom').addEventListener('click', async () => {
  const check = await checkCurrentDeckReady();
  if (!check.ok) { roomMsg(check.message); return; }
  const password = $('roomPassword').value.trim();   // 空欄なら、あいことばなし(誰でも入れる)
  const res = await window.roomCreate({ password });
  if (!res.ok) { roomMsg(res.reason); return; }
  $('roomPassword').value = '';
  enterRoom(res.id, password);
});
// あいことばの入力
let roomPromptTarget = null;
function roomPromptOpen(r) {
  roomPromptTarget = r;
  $('roomPromptTitle').textContent = r.creatorName + ' のルーム: あいことばを入力してください';
  $('roomPromptInput').value = '';
  $('roomPromptMsg').textContent = '';
  $('roomPrompt').classList.remove('hidden');
  $('roomPromptInput').focus();
}
function roomPromptClose() { roomPromptTarget = null; $('roomPrompt').classList.add('hidden'); }
$('roomPromptCancel').addEventListener('click', roomPromptClose);
async function roomPromptSubmit() {
  const r = roomPromptTarget;
  const pw = $('roomPromptInput').value.trim();
  if (!r) return;
  if (!pw) { $('roomPromptMsg').textContent = 'あいことばを入力してください。'; return; }
  const res = await window.roomJoin(r.id, pw);
  if (!res.ok) { $('roomPromptMsg').textContent = res.reason; return; }
  roomPromptClose();
  enterRoom(r.id, pw);
}
$('roomPromptOk').addEventListener('click', roomPromptSubmit);
$('roomPromptInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') roomPromptSubmit(); });
function enterRoom(id, password) {
  if (roomUnsubList) { roomUnsubList(); roomUnsubList = null; }
  roomCur = { id, password };
  roomLast = null; roomShownPlaying = false;
  roomMsg('');
  roomShow(true);
  $('roomInvite').classList.add('hidden');
  renderRoomDeck();
  if (roomUnsub) roomUnsub();
  roomUnsub = window.roomWatch(id, onRoomUpdate);
}
const roomIsHost = () => !!(roomLast && window.myUid && roomLast.creatorUid === window.myUid());
async function exitRoom() {
  const host = roomIsHost();
  const id = roomCur && roomCur.id;
  if (roomUnsub) { roomUnsub(); roomUnsub = null; }
  roomCur = null; roomLast = null;
  if (id) await window.roomLeave(id, host);
  roomShow(false);
  if (!$('roomScreen').classList.contains('hidden')) openRoomScreen();
}
function onRoomUpdate(room) {
  if (!roomCur) return;
  if (!room) {   // 解散された(または、つながりが切れた)
    if (roomUnsub) { roomUnsub(); roomUnsub = null; }
    roomCur = null; roomLast = null;
    roomShow(false);
    openRoomScreen();
    roomMsg('ルームが解散されました。');
    return;
  }
  roomLast = room;
  const me = window.myUid && window.myUid();
  renderRoomInside(room, me);
  const s = room.slots || {};
  const both = s[0] && s[1];
  const host = room.creatorUid === me;
  if (both && room.status === 'waiting' && host) window.roomSetStatus(room.id, 'playing');   // 2人そろったら、作った人が開始にする
  if (room.status === 'playing' && !roomShownPlaying) {
    roomShownPlaying = true;
    onRoomBattleStart(room, me);
  }
  if (room.status === 'waiting') roomShownPlaying = false;
}
// 2人がそろったとき: 自分の編成を持って、対人バトルを始める。バトルが終わったら、ルームの待機枠を空にして、ルームの画面に戻る
function onRoomBattleStart(room, me) {
  const s = room.slots || {};
  const mySlot = [0, 1].find(i => s[i] && s[i].uid === me);
  if (mySlot === undefined) return;   // 待機枠にいない人(見ているだけ)は、始まらない
  launchRoomBattle(room, me, mySlot);
}
async function launchRoomBattle(room, me, mySlot) {
  const check = await checkCurrentDeckReady();
  if (!check.ok || !room.battleId) {
    roomMsg(check.ok ? '対戦を始められませんでした。もう一度、枠に入りなおしてください。' : check.message);
    if (window.roomLeaveSlot) await window.roomLeaveSlot(room.id, mySlot);
    return;
  }
  const deckId = await window.getCurrentDeckId();
  const myIds = await window.getDeck(deckId);
  await loadDeckList();
  const sleeve = ((deckList.find(d => d.id === String(deckId)) || {}).sleeve) || null;
  const s = room.slots || {};
  const opp = s[1 - mySlot];
  $('roomScreen').classList.add('hidden');
  window.startPvpBattle({
    roomId: room.id, battleId: room.battleId, mySlot, host: room.creatorUid === me,
    myName: (s[mySlot] && s[mySlot].name) || 'プレイヤー', oppName: (opp && opp.name) || '相手',
    myIds, sleeve,
    onClose: () => {   // バトルを閉じた: ルームに戻る。ホストが待機枠を空ける
      if (!roomCur) return;
      if (room.creatorUid === me && window.roomSetStatus) window.roomSetStatus(room.id, 'waiting');
      openRoomScreen();
    }
  });
}
function renderRoomInside(room, me) {
  const host = room.creatorUid === me;
  $('roomInsideName').textContent = room.creatorName + ' のルーム';
  $('roomTitle').textContent = 'ルームマッチ';
  const slots = room.slots || {};
  const mine = [0, 1].find(i => slots[i] && slots[i].uid === me);
  document.querySelectorAll('.room-slot').forEach(btn => {
    const i = Number(btn.dataset.slot), v = slots[i];
    btn.textContent = '';
    btn.classList.toggle('filled', !!v);
    btn.classList.toggle('mine', !!v && v.uid === me);
    const no = document.createElement('span'); no.className = 'room-slot-no'; no.textContent = 'PLAYER ' + (i + 1);
    const nm = document.createElement('span'); nm.className = 'room-slot-name'; nm.textContent = v ? v.name : '空き';
    const sub = document.createElement('span'); sub.className = 'room-slot-sub';
    sub.textContent = v ? (v.uid === me ? 'クリックで枠から出る' : '待機中') : (mine === undefined ? 'クリックで入る' : 'クリックで、この枠に移る');
    btn.append(no, nm, sub);
  });
  $('roomPassValue').textContent = roomCur.password || 'なし(誰でも入れます)';
  $('roomPassCopy').classList.toggle('hidden', !roomCur.password);
  const members = Object.keys(room.members || {}).map(uid => Object.assign({ uid }, room.members[uid]));
  $('roomMemberCount').textContent = '(' + members.length + '人)';
  const box = $('roomMembers');
  box.textContent = '';
  members.sort((a, b) => (a.uid === room.creatorUid ? -1 : b.uid === room.creatorUid ? 1 : a.at - b.at)).forEach(m => {
    const row = document.createElement('div');
    row.className = 'room-member';
    const nm = document.createElement('span'); nm.textContent = m.name || 'プレイヤー';
    row.appendChild(nm);
    if (m.uid === room.creatorUid) { const b = document.createElement('span'); b.className = 'room-badge'; b.textContent = 'ホスト'; row.appendChild(b); }
    if (m.uid === me) { const t = document.createElement('small'); t.textContent = '(あなた)'; row.appendChild(t); }
    box.appendChild(row);
  });
  $('leaveRoom').textContent = host ? '部屋を解散する' : '部屋から出る';
}
document.querySelectorAll('.room-slot').forEach(btn => btn.addEventListener('click', async () => {
  if (!roomCur || !roomLast) return;
  const me = window.myUid && window.myUid();
  const i = Number(btn.dataset.slot), v = (roomLast.slots || {})[i];
  if (v && v.uid === me) { await window.roomLeaveSlot(roomCur.id, i); return; }
  if (v) { roomMsg('その枠は、もう埋まっています。'); return; }
  const check = await checkCurrentDeckReady();
  if (!check.ok) { roomMsg(check.message); return; }
  roomMsg('');
  const res = await window.roomTakeSlot(roomCur.id, i);
  if (!res.ok) roomMsg(res.reason);
}));
$('roomPassCopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(roomCur.password); roomMsg('合言葉をコピーしました。'); } catch (e) { roomMsg('コピーできませんでした。'); }
});
$('leaveRoom').addEventListener('click', async () => {
  const host = roomIsHost();
  if (!(await askDialog(host ? 'ルームを解散しますか?\n(中にいる人は、みんな出ることになります)' : 'ルームから出ますか?', host ? '解散する' : '出る', 'やめる'))) return;
  await exitRoom();
  roomMsg(host ? 'ルームを解散しました。' : 'ルームから出ました。');
});
// 現在の編成
async function renderRoomDeck() {
  const box = $('roomDeck');
  box.textContent = '確認中…';
  const id = await window.getCurrentDeckId();
  if (id === null) { box.textContent = 'ログイン処理中です。'; return; }
  await loadDeckList();
  const check = await checkCurrentDeckReady();
  box.textContent = '「' + deckName(id) + '」 ' + (check.ok ? '— 52枚そろっています。対戦できます。' : '— ' + check.message);
}
$('roomDeckChange').addEventListener('click', () => openCurrentDeck());
new MutationObserver(() => { if (roomCur && $('currentDeckModal').classList.contains('hidden')) renderRoomDeck(); }).observe($('currentDeckModal'), { attributes: true, attributeFilter: ['class'] });
// フレンドを招待: 合言葉つきのメールを送る
$('roomInviteBtn').addEventListener('click', async () => {
  const box = $('roomInvite');
  if (!box.classList.contains('hidden')) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  box.textContent = '読み込み中…';
  const list = window.getFriends ? await window.getFriends() : null;
  box.textContent = '';
  if (!list || !list.length) { const p = document.createElement('p'); p.className = 'mail-empty'; p.textContent = list ? 'フレンドはいません。' : 'フレンドを取得できませんでした。'; box.appendChild(p); return; }
  list.forEach(f => {
    const row = friendRow(f.name, [['招待', 'ok', async (btn) => {
      btn.disabled = true;
      const res = await window.sendMail({
        to: f.uid, subject: 'ルームへの招待',
        body: '「' + (roomLast ? roomLast.creatorName + ' のルーム' : 'ルーム') + '」に招待されました。\nルームマッチの画面の一覧から、このルームを選んで入室してください。' + (roomCur.password ? '\nあいことば: ' + roomCur.password : '')
      });
      btn.textContent = res.ok ? '送りました' : '失敗';
      if (!res.ok) { btn.disabled = false; roomMsg(res.reason || '招待を送れませんでした。'); }
    }]]);
    box.appendChild(row);
  });
});


// ===== 鍛冶屋(ミニゲーム): 一人ひとりが自分の店を営業する。鍛冶屋 / 工房 / スキル / ショップ の4つの画面 =====
function selectSmithTab(tab) {
  document.querySelectorAll('.smith-tab').forEach(b => b.classList.toggle('active', b.dataset.smith === tab));
  document.querySelectorAll('.smith-pane').forEach(p => p.classList.toggle('hidden', p.id !== 'smithPane-' + tab));
  $('smithTitle').textContent = { shop: '鍛冶屋', work: '工房', skill: 'スキル', buy: 'ショップ' }[tab];
}
let smithData = { owned: {}, placed: {} };
let smithPickSlot = null;
const smithFx = id => SMITH_FIXTURES.find(x => x.id === id);
function renderSmithSlots() {
  document.querySelectorAll('.smith-slot').forEach(b => {
    const fx = smithFx(smithData.placed[b.dataset.slot]);
    b.classList.toggle('filled', !!fx);
    b.querySelector('.slot-name').textContent = fx ? fx.name : (b.classList.contains('floor') ? '樽を置く' : '棚を置く');
  });
}
async function saveSmithData() { if (window.saveSmith) await window.saveSmith(smithData); }
function openSmithPicker(slotId) {
  smithPickSlot = slotId;
  const kind = SMITH_SLOTS.find(s => s.id === slotId).slot;
  $('smithPickerTitle').textContent = kind === 'floor' ? '置く樽を選ぶ' : '置く棚を選ぶ';
  const list = $('smithPickerList'); list.innerHTML = '';
  const items = SMITH_FIXTURES.filter(x => x.slot === kind && (smithData.owned[x.id] || 0) > 0);
  if (!items.length) {
    const p = document.createElement('p'); p.className = 'smith-pick-empty';
    p.textContent = (kind === 'floor' ? '置ける樽を持っていません。' : '置ける棚を持っていません。') + '鍛冶屋の「ショップ」で買えるようになります。';
    list.appendChild(p);
  }
  items.forEach(x => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'smith-pick';
    b.innerHTML = '<span></span><span></span>'; b.children[0].textContent = x.name; b.children[1].textContent = '持っている数 ' + smithData.owned[x.id];
    b.addEventListener('click', () => placeSmith(slotId, x.id));
    list.appendChild(b);
  });
  $('smithPickerRemove').classList.toggle('hidden', !smithData.placed[slotId]);
  $('smithPicker').classList.remove('hidden');
}
async function placeSmith(slotId, fxId) {
  const old = smithData.placed[slotId];
  if (old) smithData.owned[old] = (smithData.owned[old] || 0) + 1;
  if (fxId) { smithData.owned[fxId] = (smithData.owned[fxId] || 0) - 1; if (smithData.owned[fxId] <= 0) delete smithData.owned[fxId]; smithData.placed[slotId] = fxId; }
  else delete smithData.placed[slotId];
  $('smithPicker').classList.add('hidden'); renderSmithSlots(); await saveSmithData();
}
document.querySelectorAll('.smith-slot').forEach(b => b.addEventListener('click', () => openSmithPicker(b.dataset.slot)));
$('smithPickerClose').addEventListener('click', () => $('smithPicker').classList.add('hidden'));
$('smithPickerRemove').addEventListener('click', () => placeSmith(smithPickSlot, null));
async function openSmith() {
  selectSmithTab('shop'); $('smithScreen').classList.remove('hidden');
  if (window.getSmith) { smithData = await window.getSmith(); }
  renderSmithSlots();
}
document.querySelectorAll('.smith-tab').forEach(b => b.addEventListener('click', () => selectSmithTab(b.dataset.smith)));
$('smithBack').addEventListener('click', () => $('smithScreen').classList.add('hidden'));

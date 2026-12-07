// ===== テストプレイ用バトルフィールド(開発用・自分側のみ。あとで消す) =====
// ここの見た目は「バトル画面の構図」を確認するためのもので、ルールはまだ動かしていません。
(function () {
  const screen = document.getElementById('battleScreen');
  const ATTACK_SLOTS = 3;
  const STANDBY_SLOTS = 5;
  const LIFE_COUNT = 10;
  const DECK_COUNT = 40;
  const MANA_COUNT = 6; // マナゾーンの見た目を確認するための仮の枚数
  const MANA_USED = 2; // そのうち使用済み(横向き)の枚数
  const GRAVE_COUNT = 3; // 山の見た目を確認するための仮の枚数
  const HAND_SIZE = 7;

  function makeSlots(container, count) {
    container.textContent = '';
    for (let i = 0; i < count; i++) {
      const slot = document.createElement('div');
      slot.className = 'bf-slot';
      slot.innerHTML = '<span class="bf-compass"></span>';
      container.appendChild(slot);
    }
  }

  function renderHand() {
    const hand = document.getElementById('bfHand');
    hand.textContent = '';
    const cards = CARDS.slice().sort((a, b) => a.number - b.number).slice(0, HAND_SIZE);
    const mid = (cards.length - 1) / 2;
    cards.forEach((card, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'bf-hand-card';
      el.style.setProperty('--offset', i - mid);
      el.innerHTML = '<span class="bf-hand-number"></span><span class="bf-hand-name"></span>';
      el.querySelector('.bf-hand-number').textContent = card.number;
      el.querySelector('.bf-hand-name').textContent = card.name;
      el.addEventListener('click', () => openCardZoom(card));
      hand.appendChild(el);
    });
  }

  // カードを裏向きに積んだ山。一番上のカードと、その下に見える側面(1枚ぶんが1本の線)で厚みを出す
  function renderPile(container, count) {
    container.textContent = '';
    const thickness = count * 0.1;
    container.style.setProperty('--th', thickness + 'cqw');
    container.style.marginBottom = thickness + 'cqw';
    if (count <= 0) {
      const empty = document.createElement('div');
      empty.className = 'bf-pile-empty';
      container.appendChild(empty);
      return;
    }
    const side = document.createElement('div');
    side.className = 'bf-pile-side';
    side.style.height = (thickness + 0.4) + 'cqw';
    const top = document.createElement('div');
    top.className = 'bf-pile-card';
    container.append(side, top);
  }

  // ライフ: 裏向きのカードを少しずつずらして並べる
  function renderLife(count) {
    const box = document.getElementById('bfLife');
    box.textContent = '';
    for (let i = 0; i < count; i++) {
      const card = document.createElement('div');
      card.className = 'bf-life-card';
      card.style.setProperty('--i', i);
      box.appendChild(card);
    }
    document.getElementById('bfLifeCount').textContent = count;
  }

  // マナゾーン: 表向きで重ねて置く。使用済み(横向き)/未使用(縦向き)はクリックで切り替え(テスト用)
  let manaCards = [];
  function renderMana() {
    const zone = document.getElementById('bfMana');
    zone.textContent = '';
    const row = document.createElement('div');
    row.className = 'bf-mana-row';
    const step = manaCards.length > 1 ? Math.min(3, 15 / (manaCards.length - 1)) : 0;
    manaCards.forEach((mana, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'bf-mana-card' + (mana.tapped ? ' tapped' : '');
      el.style.left = 'calc(' + (1.2 + i * step) + 'cqw + 0.6cqw)';
      el.textContent = mana.card.number;
      el.title = mana.card.name + (mana.tapped ? '(使用済み)' : '(未使用)');
      el.addEventListener('click', () => { mana.tapped = !mana.tapped; renderMana(); });
      row.appendChild(el);
    });
    zone.appendChild(row);
  }

  // 墓地一覧
  const graveCards = () => CARDS.slice().sort((a, b) => a.number - b.number).slice(0, GRAVE_COUNT);
  function openGrave() {
    const cards = graveCards();
    document.getElementById('graveModalTitle').textContent = '墓地(' + cards.length + '枚)';
    const list = document.getElementById('graveList');
    list.textContent = '';
    if (cards.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'bf-modal-empty';
      empty.textContent = '墓地にカードはありません';
      list.appendChild(empty);
    }
    cards.forEach(card => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'zukan-item';
      const face = document.createElement('div');
      face.className = 'card-face owned';
      face.textContent = card.number;
      const name = document.createElement('div');
      name.className = 'zukan-name';
      name.textContent = card.name;
      item.append(face, name);
      item.addEventListener('click', () => openCardZoom(card));
      list.appendChild(item);
    });
    document.getElementById('graveModal').classList.remove('hidden');
  }
  function closeGrave() {
    document.getElementById('graveModal').classList.add('hidden');
  }

  function openBattle() {
    makeSlots(document.getElementById('bfAttack'), ATTACK_SLOTS);
    makeSlots(document.getElementById('bfStandby'), STANDBY_SLOTS);
    renderHand();
    renderLife(LIFE_COUNT);
    manaCards = CARDS.slice().sort((a, b) => a.number - b.number).slice(0, MANA_COUNT)
      .map((card, i) => ({ card, tapped: i < MANA_USED }));
    renderMana();
    closeGrave();
    renderPile(document.getElementById('bfDeckPile'), DECK_COUNT);
    document.getElementById('bfDeck').textContent = '残り' + DECK_COUNT + '枚';
    renderPile(document.getElementById('bfGravePile'), GRAVE_COUNT);
    document.getElementById('bfGrave').textContent = GRAVE_COUNT;
    screen.classList.remove('hidden');
  }

  function closeBattle() {
    screen.classList.add('hidden');
  }

  document.getElementById('testBattleButton').addEventListener('click', openBattle);
  document.getElementById('exitBattle').addEventListener('click', closeBattle);
  document.querySelector('.bf-grave').addEventListener('click', openGrave);
  document.getElementById('closeGrave').addEventListener('click', closeGrave);
  document.getElementById('graveModal').addEventListener('click', (event) => {
    if (event.target.id === 'graveModal') closeGrave();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || screen.classList.contains('hidden')) return;
    if (!document.getElementById('cardZoom').classList.contains('hidden')) return;
    if (!document.getElementById('graveModal').classList.contains('hidden')) closeGrave();
    else closeBattle();
  });
})();

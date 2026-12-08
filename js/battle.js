// ===== テストプレイ用バトルフィールド(開発用・自分側のみ。あとで消す) =====
// ここの見た目は「バトル画面の構図」を確認するためのもので、ルールはまだ動かしていません。
(function () {
  const screen = document.getElementById('battleScreen');
  const ATTACK_SLOTS = 3;
  const STANDBY_SLOTS = 5;
  const LIFE_COUNT = 10;
  const DECK_COUNT = 40;
  const MANA_COUNT = 9; // マナゾーンの見た目を確認するための仮の枚数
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

  // 自分の手札と場(テスト用の状態)。手札のカードを空いている場へドラッグすると召喚できる
  // ※ コストの支払い・カードの種類による置ける場所の違いは、まだ決まっていないので見ていない
  let handCards = [];
  const field = { attack: [], standby: [] };
  const draggedFrom = { cardId: null };

  function renderHand() {
    const hand = document.getElementById('bfHand');
    hand.textContent = '';
    const mid = (handCards.length - 1) / 2;
    handCards.forEach((card, i) => {
      const el = document.createElement('div');
      el.className = 'bf-hand-card';
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      el.style.setProperty('--offset', i - mid);
      el.innerHTML = '<span class="bf-hand-number"></span><span class="bf-hand-name"></span>';
      el.querySelector('.bf-hand-number').textContent = card.number;
      el.querySelector('.bf-hand-name').textContent = card.name;
      el.addEventListener('click', () => openCardZoom(card, { reveal: true }));
      // 手札のカードを、空いている場へドラッグすると召喚できる(マウス・タッチ画面どちらでも)
      setupPointerDrag(el, {
        ghostParent: document.getElementById('battleStage'),
        targetAt: (under) => under.closest('.bf-slot[data-zone]:not(.filled)'),
        onStart: () => { draggedFrom.cardId = card.id; screen.classList.add('bf-dropping'); el.classList.add('dragging'); },
        onEnd: () => { screen.classList.remove('bf-dropping'); el.classList.remove('dragging'); },
        onHover: (next, prev) => {
          if (prev) prev.classList.remove('drop-target');
          if (next) next.classList.add('drop-target');
        },
        onDrop: (slot) => summon(slot.dataset.zone, Number(slot.dataset.index))
      });
      hand.appendChild(el);
    });
  }

  // 自分の場(アタックライン・スタンバイライン)を描く。空いている枠には、手札のカードを落とせる
  function summon(zone, index) {
    const card = handCards.find(c => c.id === draggedFrom.cardId);
    if (!card || field[zone][index]) return;
    handCards = handCards.filter(c => c !== card);
    field[zone][index] = card;
    draggedFrom.cardId = null;
    screen.classList.remove('bf-dropping');
    renderHand();
    updateDevButtons();
    renderField({ zone, index });
  }

  function renderField(justSummoned) {
    [['attack', 'bfAttack'], ['standby', 'bfStandby']].forEach(([zone, boxId]) => {
      const box = document.getElementById(boxId);
      box.textContent = '';
      field[zone].forEach((card, index) => {
        if (card) {
          const el = makeFieldCard(card);
          // 召喚した直後のカードは、枠の少し上に浮かんでから、場にふわっと降りる演出をつける
          if (justSummoned && justSummoned.zone === zone && justSummoned.index === index) {
            el.classList.add('summoning');
            el.addEventListener('animationend', () => el.classList.remove('summoning'), { once: true });
          }
          box.appendChild(el);
          return;
        }
        const slot = document.createElement('div');
        slot.className = 'bf-slot';
        slot.innerHTML = '<span class="bf-compass"></span>';
        slot.dataset.zone = zone;
        slot.dataset.index = index;
        box.appendChild(slot);
      });
    });
  }

  // カードを裏向きに積んだ山。本物の立体(直方体)として作り、枚数ぶんの厚みを持たせる
  const PILE_W = 5.6;      // カードの幅(cqw)
  const PILE_H = 7.84;     // カードの高さ(cqw)
  const PILE_STEP = 0.16;  // 1枚ぶんの厚み(cqw)
  const PILE_TILT = 42;    // 手前に傾ける角度
  function renderPile(container, count) {
    container.textContent = '';
    const thickness = count * PILE_STEP;
    const rad = PILE_TILT * Math.PI / 180;
    const total = PILE_H * Math.cos(rad) + thickness * Math.sin(rad);
    container.style.height = total + 'cqw';
    container.style.setProperty('--w', PILE_W + 'cqw');
    container.style.setProperty('--h', PILE_H + 'cqw');
    container.style.setProperty('--t', thickness + 'cqw');
    container.style.setProperty('--step', PILE_STEP + 'cqw');
    if (count <= 0) {
      const empty = document.createElement('div');
      empty.className = 'bf-pile-empty';
      container.appendChild(empty);
      return;
    }
    const box = document.createElement('div');
    box.className = 'bf-box';
    box.style.transform = 'rotateX(' + PILE_TILT + 'deg)';
    ['top', 'front', 'back', 'left', 'right'].forEach(name => {
      const face = document.createElement('div');
      face.className = 'bf-face bf-face-' + name;
      box.appendChild(face);
    });
    container.appendChild(box);
  }

  // ライフ: 裏向きのカードを少しずつずらして並べる
  function renderLife(count, boxId, countId) {
    const box = document.getElementById(boxId);
    box.textContent = '';
    for (let i = 0; i < count; i++) {
      const card = document.createElement('div');
      card.className = 'bf-life-card';
      card.style.setProperty('--i', i);
      box.appendChild(card);
    }
    if (countId) document.getElementById(countId).textContent = count;
  }

  // マナゾーン: 表向きで重ねて置く。使用済み(横向き)/未使用(縦向き)はクリックで切り替え(テスト用)
  let manaCards = [];
  const MANA_PER_ROW = 6;
  // マナゾーンを描く。toggle=true: クリックで使用済み/未使用を切り替え(自分側のテスト用)、false: クリックで拡大
  function renderManaZone(zone, list, toggle) {
    zone.textContent = '';
    const row = document.createElement('div');
    row.className = 'bf-mana-row';
    list.forEach((mana, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'bf-mana-card' + (mana.tapped ? ' tapped' : '');
      // 横が詰まったら、2列目(手前側)に並べる
      el.style.left = (1.6 + (i % MANA_PER_ROW) * 2.6) + 'cqw';
      el.style.top = (0.3 + Math.floor(i / MANA_PER_ROW) * 5.6) + 'cqw';
      el.textContent = mana.card.number;
      el.title = mana.card.name + (mana.tapped ? '(使用済み)' : '(未使用)');
      el.addEventListener('click', toggle
        ? () => { mana.tapped = !mana.tapped; renderMana(); }
        : () => openCardZoom(mana.card, { reveal: true, noFlip: true }));
      row.appendChild(el);
    });
    zone.appendChild(row);
  }
  function renderMana() {
    renderManaZone(document.getElementById('bfMana'), manaCards, true);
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
      item.addEventListener('click', () => openCardZoom(card, { reveal: true }));
      list.appendChild(item);
    });
    document.getElementById('graveModal').classList.remove('hidden');
  }
  function closeGrave() {
    document.getElementById('graveModal').classList.add('hidden');
  }

  // アニマゾーン: アニマのカードを1枚置く(テスト用に、図鑑にあるアニマのカードを使う)
  function renderAnima() {
    const zone = document.getElementById('bfAnima');
    zone.textContent = '';
    const card = CARDS.find(c => getCardType(c) === 'anima');
    zone.classList.toggle('filled', !!card);
    if (!card) {
      zone.innerHTML = '<span class="bf-compass"></span>';
      return;
    }
    const number = document.createElement('span');
    number.className = 'bf-anima-number';
    number.textContent = card.number;
    const name = document.createElement('span');
    name.className = 'bf-anima-name';
    name.textContent = card.name;
    zone.append(number, name);
    zone.title = card.name;
    zone.onclick = () => openCardZoom(card, { reveal: true, noFlip: true }); // アニマは解放まで裏を見せない
  }

  // ===== 相手側(テスト用の見た目) =====
  // 見えるのは、ライフ・マナ・手札の「枚数の見た目」と、場に出ているカード。
  // 山札と墓地の枚数は見えないように、山の厚みは枚数に関係なく同じにする。
  const OPP_LIFE = 8;
  const OPP_HAND = 6;
  const OPP_PILE_LOOK = 20;

  function makeFieldCard(card) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'bf-slot filled';
    el.innerHTML = '<span class="bf-anima-number"></span><span class="bf-anima-name"></span>';
    el.querySelector('.bf-anima-number').textContent = card.number;
    el.querySelector('.bf-anima-name').textContent = card.name;
    el.addEventListener('click', () => openCardZoom(card, { reveal: true, noFlip: true }));
    return el;
  }

  function renderOpponent() {
    const sorted = CARDS.slice().sort((a, b) => a.number - b.number);
    const normals = sorted.filter(c => getCardType(c) === 'normal');
    const animas = sorted.filter(c => getCardType(c) === 'anima');

    renderLife(OPP_LIFE, 'oppLife', null);
    renderManaZone(document.getElementById('oppMana'),
      sorted.slice(3, 8).map((card, i) => ({ card, tapped: i < 3 })), false);
    renderPile(document.getElementById('oppDeckPile'), OPP_PILE_LOOK);
    renderPile(document.getElementById('oppGravePile'), OPP_PILE_LOOK);

    makeSlots(document.getElementById('oppAttack'), ATTACK_SLOTS);
    makeSlots(document.getElementById('oppStandby'), STANDBY_SLOTS);
    const place = (boxId, cards) => {
      const slots = document.getElementById(boxId).children;
      cards.forEach((card, i) => slots[i].replaceWith(makeFieldCard(card)));
    };
    place('oppAttack', normals.slice(0, 2));
    place('oppStandby', normals.slice(2, 5));

    const anima = document.getElementById('oppAnima');
    anima.textContent = '';
    const oppAnima = animas[animas.length > 1 ? 1 : 0];
    if (oppAnima) {
      const filled = makeFieldCard(oppAnima);
      anima.replaceWith(filled);
      filled.id = 'oppAnima';
    }

    const hand = document.getElementById('oppHand');
    hand.textContent = '';
    const mid = (OPP_HAND - 1) / 2;
    for (let i = 0; i < OPP_HAND; i++) {
      const back = document.createElement('div');
      back.className = 'bf-hand-card back';
      back.style.setProperty('--offset', i - mid);
      hand.appendChild(back);
    }
  }

  // ===== 山札の演出: シャッフル / ドロー =====
  // (テスト用の「山札をシャッフル」「1枚ドロー」ボタンから動かす)
  const MAX_HAND = 10;
  let deckCount = DECK_COUNT;
  let busy = false; // 演出中は、次の演出を始めない

  function updateDeck() {
    renderPile(document.getElementById('bfDeckPile'), deckCount);
    document.getElementById('bfDeck').textContent = '残り' + deckCount + '枚';
  }
  function updateDevButtons() {
    document.getElementById('devShuffle').disabled = busy || deckCount < 3;
    document.getElementById('devShuffleRiffle').disabled = busy || deckCount < 2;
    document.getElementById('devDraw').disabled = busy || deckCount < 1 || handCards.length >= MAX_HAND;
  }

  // シャッフル(ヒンズーではなく「山分けシャッフル」): 山札の上から1枚ずつ、3つの山に順番に配って分け、
  // 3つの山を重ねて1つの山に戻す。これを2回くり返す。カードを傷めずに相手のカードを切るときのやり方
  async function shuffleDeck() {
    if (busy || deckCount < 3) return;
    busy = true;
    updateDevButtons();
    const pile = document.getElementById('bfDeckPile');
    const realBox = pile.querySelector('.bf-box');
    const PILES = 3;
    const K = Math.min(12, deckCount - (deckCount % PILES)); // 動かすカードの枚数(見た目用)
    const per = K / PILES;
    const DZ = 0.22;                  // カード1枚ぶんの重なりの高さ(cqw)
    const PX = [0, -7.2, -14.4];      // 3つの山の横の位置(cqw)。1つ目は元の山札の位置
    const CYCLES = 2;
    const CYCLE_MS = 1500;
    const total = CYCLES * CYCLE_MS;

    const box = document.createElement('div');
    box.className = 'bf-box';
    box.style.transform = realBox.style.transform;
    const cards = [];
    for (let k = 0; k < K; k++) {
      const el = document.createElement('div');
      el.className = 'bf-face bf-face-top bf-temp-card';
      el.style.transform = 'translateZ(' + (k * DZ) + 'cqw)';
      box.appendChild(el);
      cards.push(el);
    }
    pile.appendChild(box);
    realBox.style.visibility = 'hidden';

    const tf = (x, z, rot) => 'translateX(' + x + 'cqw) translateZ(' + z + 'cqw) rotateZ(' + (rot || 0) + 'deg)';
    let cur = cards.map((_, e) => e); // 各カードが、いま山の下から何枚目にいるか
    const frames = cards.map(() => []);
    for (let c = 0; c < CYCLES; c++) {
      const t0 = c * CYCLE_MS;
      const order = cards.map((_, e) => e).sort((a, b) => cur[b] - cur[a]); // 上のカードから順に
      const next = [];
      order.forEach((e, d) => {
        const p = d % PILES;               // 何番目の山に置くか
        const l = Math.floor(d / PILES);   // その山の下から何枚目か
        const f = frames[e];
        const stackT = tf(0, cur[e] * DZ);
        const landT = tf(PX[p], l * DZ);
        const dealAt = t0 + 40 * d;
        f.push({ offset: t0 / total, transform: stackT });
        f.push({ offset: dealAt / total, transform: stackT, easing: 'ease-out' });
        f.push({ offset: (dealAt + 90) / total, transform: tf(PX[p] / 2, cur[e] * DZ / 2 + 2.2, p ? -3 : 0) });
        f.push({ offset: (dealAt + 180) / total, transform: landT });
        if (p === 0) {
          next[e] = l;
        } else {
          // 配り終わったら、2つ目・3つ目の山を、順に1つ目の山の上へ重ねる
          const gatherAt = t0 + 700 + p * 220 + 15 * l;
          const newPos = p * per + l;
          f.push({ offset: gatherAt / total, transform: landT, easing: 'ease-in-out' });
          f.push({ offset: (gatherAt + 120) / total, transform: tf(PX[p] / 2, 3 + l * DZ, 0) });
          f.push({ offset: (gatherAt + 250) / total, transform: tf(0, newPos * DZ) });
          next[e] = newPos;
        }
      });
      cur = next;
    }
    const anims = cards.map((el, e) => {
      const f = frames[e].slice();
      f.push({ offset: 1, transform: tf(0, cur[e] * DZ) });
      return el.animate(f, { duration: total, fill: 'forwards' });
    });
    await Promise.all(anims.map(a => a.finished.catch(() => null)));
    box.remove();
    realBox.style.visibility = '';
    busy = false;
    updateDevButtons();
  }

  // 前のシャッフル(見比べ用): 山が左右2つに分かれ、カードが交互に重なり合う(2回)
  async function shuffleDeckRiffle() {
    if (busy || deckCount < 2) return;
    busy = true;
    updateDevButtons();
    const pile = document.getElementById('bfDeckPile');
    const realBox = pile.querySelector('.bf-box');
    const K = Math.min(12, deckCount - (deckCount % 2));
    const half = K / 2;
    const DZ = 0.22;
    const SPLIT_X = 6.8;
    const CYCLES = 2;
    const CYCLE_MS = 1000;
    const total = CYCLES * CYCLE_MS;

    const box = document.createElement('div');
    box.className = 'bf-box';
    box.style.transform = realBox.style.transform;
    const cards = [];
    for (let k = 0; k < K; k++) {
      const el = document.createElement('div');
      el.className = 'bf-face bf-face-top bf-temp-card';
      el.style.transform = 'translateZ(' + (k * DZ) + 'cqw)';
      box.appendChild(el);
      cards.push(el);
    }
    pile.appendChild(box);
    realBox.style.visibility = 'hidden';

    const tf = (x, z, rot) => 'translateX(' + x + 'cqw) translateZ(' + z + 'cqw) rotateZ(' + (rot || 0) + 'deg)';
    let pos = cards.map((_, k) => k);
    const frames = cards.map(() => []);
    for (let c = 0; c < CYCLES; c++) {
      const t0 = c * CYCLE_MS;
      const nextPos = [];
      cards.forEach((_, k) => {
        const p = pos[k];
        const left = p < half;
        const inHalf = left ? p : p - half;
        const merged = inHalf * 2 + (left ? 0 : 1); // 左右から交互に重なる
        nextPos[k] = merged;
        const split = tf(left ? -SPLIT_X : SPLIT_X, inHalf * DZ + 0.4, left ? -5 : 5);
        const f = frames[k];
        f.push({ offset: t0 / total, transform: tf(0, p * DZ), easing: 'ease-in-out' });
        f.push({ offset: (t0 + 300) / total, transform: split });
        f.push({ offset: (t0 + 400 + 40 * merged) / total, transform: split, easing: 'ease-in' });
        f.push({ offset: (t0 + 400 + 40 * merged + 120) / total, transform: tf(0, merged * DZ) });
      });
      pos = nextPos;
    }
    const anims = cards.map((el, k) => {
      const f = frames[k].slice();
      f.push({ offset: 1, transform: tf(0, pos[k] * DZ) });
      return el.animate(f, { duration: total, fill: 'forwards' });
    });
    await Promise.all(anims.map(a => a.finished.catch(() => null)));
    box.remove();
    realBox.style.visibility = '';
    busy = false;
    updateDevButtons();
  }

  // ドロー: 山札の一番上のカードが、裏向きで持ち上がり、くるっと表に返りながら手札へ飛んでいく
  async function drawCard() {
    if (busy || deckCount < 1 || handCards.length >= MAX_HAND) return;
    busy = true;
    const pile = document.getElementById('bfDeckPile');
    const startRect = pile.querySelector('.bf-face-top').getBoundingClientRect();
    const pool = CARDS.filter(c => getCardType(c) === 'normal');
    const card = pool[Math.floor(Math.random() * pool.length)];
    deckCount--;
    handCards.push(card);
    updateDeck();
    renderHand();
    updateDevButtons();

    const hand = document.getElementById('bfHand');
    const newEl = hand.lastElementChild;
    newEl.style.visibility = 'hidden';
    const stage = document.getElementById('battleStage');
    const sr = stage.getBoundingClientRect();
    const target = newEl.getBoundingClientRect();
    const w = newEl.offsetWidth;
    const h = newEl.offsetHeight;
    const tx = target.left + target.width / 2;
    const ty = target.top + target.height / 2;
    const sx = startRect.left + startRect.width / 2 - tx;
    const sy = startRect.top + startRect.height / 2 - ty;
    const rot = parseFloat(newEl.style.getPropertyValue('--offset')) * 3;

    const fly = document.createElement('div');
    fly.className = 'bf-fly';
    fly.style.width = w + 'px';
    fly.style.height = h + 'px';
    fly.style.left = (tx - sr.left - w / 2) + 'px';
    fly.style.top = (ty - sr.top - h / 2) + 'px';
    fly.innerHTML = '<div class="bf-fly-back"></div><div class="bf-fly-front"><span class="bf-hand-number"></span><span class="bf-hand-name"></span></div>';
    fly.querySelector('.bf-hand-number').textContent = card.number;
    fly.querySelector('.bf-hand-name').textContent = card.name;
    stage.appendChild(fly);

    // 山札に置いてあるカードと同じ角度(傾き)で引き出し、裏向きのまま画面の下へスライド →
    // 手前で自分の側へめくって表にする(相手には見せない) → 手札へ
    const P = 'perspective(900px) ';
    // 山札の一番上のカードの見た目の縦横比から、いまの傾きの角度を求める
    const ratio = Math.min(1, (startRect.height / startRect.width) / (h / w));
    const tilt = Math.acos(ratio) * 180 / Math.PI;
    const slideY = Math.min(sy + h * 1.0, sr.bottom - ty + h * 0.15); // 画面の下端を越えない
    const anim = fly.animate([
      { transform: P + 'translate(' + sx + 'px,' + sy + 'px) scale(' + (startRect.width / w) + ') rotate(0deg) rotateX(' + tilt + 'deg)', offset: 0, easing: 'cubic-bezier(0.4, 0, 0.7, 1)' },
      { transform: P + 'translate(' + sx + 'px,' + slideY + 'px) scale(1) rotate(0deg) rotateX(0deg)', offset: 0.36, easing: 'linear' },
      { transform: P + 'translate(' + (sx * 0.5) + 'px,' + (slideY - h * 0.28) + 'px) scale(1.1) rotate(0deg) rotateX(-90deg)', offset: 0.7, easing: 'cubic-bezier(0.2, 0.6, 0.3, 1)' },
      { transform: P + 'translate(0px,0px) scale(1) rotate(' + rot + 'deg) rotateX(-180deg)', offset: 1 }
    ], { duration: 850, fill: 'forwards' });
    await anim.finished.catch(() => null);
    fly.remove();
    newEl.style.visibility = '';
    busy = false;
    updateDevButtons();
  }

  function openBattle() {
    const normals = CARDS.slice().sort((a, b) => a.number - b.number).filter(c => getCardType(c) === 'normal');
    handCards = normals.slice(0, HAND_SIZE);
    field.attack = new Array(ATTACK_SLOTS).fill(null);
    field.standby = new Array(STANDBY_SLOTS).fill(null);
    renderHand();
    renderField();
    renderLife(LIFE_COUNT, 'bfLife', 'bfLifeCount');
    manaCards = CARDS.slice().sort((a, b) => a.number - b.number).slice(0, MANA_COUNT)
      .map((card, i) => ({ card, tapped: i < MANA_USED }));
    renderMana();
    renderAnima();
    renderOpponent();
    closeGrave();
    deckCount = DECK_COUNT;
    busy = false;
    updateDeck();
    updateDevButtons();
    renderPile(document.getElementById('bfGravePile'), GRAVE_COUNT);
    document.getElementById('bfGrave').textContent = GRAVE_COUNT;
    screen.classList.remove('hidden');
  }

  function closeBattle() {
    screen.classList.add('hidden');
  }

  document.getElementById('testBattleButton').addEventListener('click', openBattle);
  document.getElementById('exitBattle').addEventListener('click', closeBattle);
  document.getElementById('devShuffle').addEventListener('click', shuffleDeck);
  document.getElementById('devShuffleRiffle').addEventListener('click', shuffleDeckRiffle);
  document.getElementById('devDraw').addEventListener('click', drawCard);
  document.querySelector('.bf-grave').addEventListener('click', openGrave);
  document.getElementById('closeGrave').addEventListener('click', closeGrave);
  document.getElementById('graveModal').addEventListener('click', (event) => {
    if (event.target.id === 'graveModal') closeGrave();
  });
  // Escキー: 拡大表示が開いていれば拡大だけ閉じ(lobby.js側の処理)、墓地一覧が開いていれば一覧を閉じ、
  // どちらもなければバトル画面を閉じる。lobby.jsの処理より先に、拡大表示の状態を覚えておく
  let zoomWasOpen = false;
  document.addEventListener('keydown', (event) => {
    zoomWasOpen = !document.getElementById('cardZoom').classList.contains('hidden');
  }, true);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || screen.classList.contains('hidden') || zoomWasOpen) return;
    if (!document.getElementById('graveModal').classList.contains('hidden')) closeGrave();
    else closeBattle();
  });
})();

// ===== テストプレイ用バトルフィールド(開発用・自分側のみ。あとで消す) =====
// ここの見た目は「バトル画面の構図」を確認するためのもので、ルールはまだ動かしていません。
(function () {
  const screen = document.getElementById('battleScreen');
  const ATTACK_SLOTS = 3;
  const STANDBY_SLOTS = 5;
  const ETHER_MAX = 5;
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

  function renderEther(count) {
    const box = document.getElementById('bfEtherSlots');
    box.textContent = '';
    for (let i = 0; i < ETHER_MAX; i++) {
      const gem = document.createElement('span');
      gem.className = 'bf-crystal small' + (i < count ? ' on' : '');
      box.appendChild(gem);
    }
  }

  function openBattle() {
    makeSlots(document.getElementById('bfAttack'), ATTACK_SLOTS);
    makeSlots(document.getElementById('bfStandby'), STANDBY_SLOTS);
    renderHand();
    renderEther(0);
    screen.classList.remove('hidden');
  }

  function closeBattle() {
    screen.classList.add('hidden');
  }

  document.getElementById('testBattleButton').addEventListener('click', openBattle);
  document.getElementById('exitBattle').addEventListener('click', closeBattle);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !screen.classList.contains('hidden') &&
        document.getElementById('cardZoom').classList.contains('hidden')) closeBattle();
  });
})();

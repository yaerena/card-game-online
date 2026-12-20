// スマホ表示の切り替え(表示形式: 自動 / PC / スマホ)
// - <html data-display="phone"|"pc"> を付け外しする。スマホ用の見た目は css/mobile.css が担当
// - スマホ表示は横向き専用。縦向きのときは「横向きにしてください」の案内を全画面で出す
// - マイページに「表示形式」の選択欄を足す(index.html は変更しない)
// - あわせて、追加のCSS(mobile.css / result.css)も、ここから読み込む
// - 勝敗・山札切れの表示を、VICTORY / DEFEAT / Library Out にそろえる(battle.js はそのまま)
(() => {
  const KEY = 'displayMode';
  const root = document.documentElement;

  // 追加のCSSが、まだ読み込まれていなければ、ここで読み込む
  ['mobile.css', 'result.css'].forEach((name) => {
    if (document.querySelector('link[href*="' + name + '"]')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = './css/' + name;
    document.head.appendChild(link);
  });

  // スマホ表示のとき: ページ自体は上下にスワイプで動かないようにする(画面を固定する)。
  // 100vh はアドレスバーの分だけ画面より大きく、ページがずれて動いてしまう原因になる。
  // 一覧などの中のスクロールは、これまで通り使える。
  const lock = document.createElement('style');
  lock.textContent =
    'html[data-display="phone"], html[data-display="phone"] body { height: 100%; min-height: 0; overflow: hidden; overscroll-behavior: none; }' +
    'html[data-display="phone"] body { position: fixed; inset: 0; width: 100%; }' +
    'html[data-display="phone"] .lobby { height: 100%; min-height: 0; overflow: hidden; }';
  document.head.appendChild(lock);

  // バトルで出る大きな文字(「勝利」「敗北」「ライブラリーアウト」)を、英語の表示と色に差し替える。
  // 文字は表示される前に書き換えるので、元の文字がちらつくことはない。
  // battle.js の中ですでに VICTORY / DEFEAT にしているときは(result が付いているときは)何もしない。
  function styleBanner(b) {
    if (!b || b.classList.contains('result')) return;
    const t = (b.textContent || '').trim();
    if (t.indexOf('勝利') === 0) {
      b.textContent = 'VICTORY';
      b.classList.add('big', 'result', 'victory');
    } else if (t.indexOf('敗北') === 0) {
      b.textContent = 'DEFEAT';
      b.classList.add('big', 'result', 'defeat');
    } else if (t.indexOf('ライブラリーアウト') !== -1) {
      b.textContent = 'Library Out';
      b.classList.add('big', 'result', 'libraryout');
    }
  }
  function watchBanners() {
    const mo = new MutationObserver((muts) => {
      muts.forEach((m) => m.addedNodes.forEach((n) => {
        if (n.nodeType !== 1) return;
        if (n.classList.contains('bf-banner')) styleBanner(n);
        else n.querySelectorAll('.bf-banner').forEach(styleBanner);
      }));
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  const isSmallTouch = () =>
    matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700;

  function getChoice() {
    try { return localStorage.getItem(KEY) || 'auto'; } catch (e) { return 'auto'; }
  }
  function saveChoice(c) {
    try { localStorage.setItem(KEY, c); } catch (e) { /* 保存できなくても、この画面では切り替わる */ }
  }
  function resolve(choice) {
    if (choice === 'phone' || choice === 'pc') return choice;
    return isSmallTouch() ? 'phone' : 'pc';
  }

  function apply() {
    const choice = getChoice();
    const display = resolve(choice);
    root.dataset.display = display;
    // スマホでPC表示を選んだときは、PC用の広さ(1280px)で表示して、縮小して見せる
    const meta = document.querySelector('meta[name="viewport"]');
    if (meta) {
      meta.setAttribute('content',
        (display === 'pc' && isSmallTouch()) ? 'width=1280' : 'width=device-width, initial-scale=1');
    }
    document.querySelectorAll('#displayModeChoices .cpu-choice').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === choice);
    });
  }

  // 全画面にして、横向きに固定してみる(Androidなどで効く。iPhoneは未対応)
  async function tryLockLandscape() {
    try {
      if (root.requestFullscreen && !document.fullscreenElement) await root.requestFullscreen();
      if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
    } catch (e) { /* 使えない端末では、案内の画面だけで進める */ }
  }

  function buildGuard() {
    const g = document.createElement('div');
    g.id = 'rotateGuard';
    g.innerHTML =
      '<div class="rg-icon">⟳</div>' +
      '<p>スマホを横向きにしてください</p>' +
      '<button type="button" id="rgFull">全画面にして横向きに固定する</button>' +
      '<button type="button" id="rgPc" class="rg-sub">PC表示に切り替える</button>';
    document.body.appendChild(g);
    const full = g.querySelector('#rgFull');
    if (!root.requestFullscreen) full.hidden = true;
    full.addEventListener('click', tryLockLandscape);
    g.querySelector('#rgPc').addEventListener('click', () => { saveChoice('pc'); apply(); });
  }

  function buildMyPageChoice() {
    const card = document.querySelector('#myPage .mypage-card');
    const anchor = document.getElementById('myPageMessage');
    if (!card || !anchor) return;
    const box = document.createElement('div');
    box.id = 'displayModeBox';
    box.innerHTML =
      '<div class="field-label">表示形式</div>' +
      '<div class="cpu-choices" id="displayModeChoices">' +
      '<button type="button" class="cpu-choice" data-mode="auto">自動</button>' +
      '<button type="button" class="cpu-choice" data-mode="pc">PC</button>' +
      '<button type="button" class="cpu-choice" data-mode="phone">スマホ(横向き)</button>' +
      '</div>' +
      '<p class="field-help">自動は、端末に合わせて切り替えます。スマホ表示は横向き専用です。選ぶとすぐに切り替わります。</p>';
    card.insertBefore(box, anchor);
    box.querySelectorAll('.cpu-choice').forEach((b) => {
      b.addEventListener('click', () => { saveChoice(b.dataset.mode); apply(); });
    });
  }

  // 画面が出来る前でも、先に表示形式を決めておく(切り替わりのちらつきを防ぐ)
  apply();
  document.addEventListener('DOMContentLoaded', () => {
    buildGuard();
    buildMyPageChoice();
    watchBanners();
    apply();
  });
})();

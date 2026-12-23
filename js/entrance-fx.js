// カードごとの登場演出(エーススペックの登場演出 aceCutin の中から呼ばれる)
// 永劫の勇者ルーク: 光の剣がカードに突き刺さり、光の羽が広がって、カードを包むように纏う
(() => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));

  // 光の羽(左の羽)。根元は右端の中央で、羽根が左へ扇のように広がる。右の羽は、これを左右反転して使う
  function wingSvg(id) {
    const root = { x: 192, y: 130 };
    const feather = (len, w, ang, op, fill) =>
      '<path transform="translate(' + root.x + ' ' + root.y + ') rotate(' + ang.toFixed(1) + ')" opacity="' + op + '" fill="' + fill + '" stroke="rgba(255,244,190,0.95)" stroke-width="1.4" stroke-linejoin="round" d="M0 0 C' +
      (w).toFixed(1) + ' ' + (-len * 0.2).toFixed(1) + ' ' + (w * 0.9).toFixed(1) + ' ' + (-len * 0.75).toFixed(1) + ' 0 ' + (-len).toFixed(1) + ' C' +
      (-w * 0.9).toFixed(1) + ' ' + (-len * 0.75).toFixed(1) + ' ' + (-w).toFixed(1) + ' ' + (-len * 0.2).toFixed(1) + ' 0 0Z"/>';
    let outer = '', inner = '';
    const n = 9;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);                       // 0(上)〜1(下)
      const ang = -28 - t * 124;                   // 上向き 〜 下向き(左側へ扇状)
      const len = 132 - Math.abs(t - 0.38) * 85;   // 真ん中あたりが、いちばん長い
      const w = 20 - Math.abs(t - 0.4) * 7;
      outer += feather(len, w, ang, 0.9, 'url(#lxg' + id + ')');
      inner += feather(len * 0.6, w * 0.85, ang + 5, 0.85, 'url(#lxh' + id + ')');
    }
    return '<svg viewBox="0 0 200 260" xmlns="http://www.w3.org/2000/svg"><defs>' +
      '<linearGradient id="lxg' + id + '" gradientUnits="userSpaceOnUse" x1="192" y1="0" x2="20" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#fff1b8"/><stop offset="1" stop-color="#ffdd77" stop-opacity="0.8"/></linearGradient>' +
      '<linearGradient id="lxh' + id + '" gradientUnits="userSpaceOnUse" x1="192" y1="0" x2="80" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ffe591"/></linearGradient>' +
      '</defs>' + outer + inner + '</svg>';
  }

  // fx: 登場演出の画面(.bf-ace-fx) / cardEl: 叩きつけられた大きなカード / stage: バトルの画面
  window.lukeEternalFx = async function (fx, cardEl, stage) {
    fx.style.perspective = '110cqw';
    const mk = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html) d.innerHTML = html; fx.appendChild(d); return d; };
    const sword = mk('lx-sword', '<img src="images/光の剣.png" alt="" draggable="false">');
    const ring = mk('lx-ring');
    const aura = mk('lx-aura');
    const wingL = mk('lx-wing lx-wing-l', wingSvg('l'));
    const wingR = mk('lx-wing lx-wing-r', wingSvg('r'));
    const fin = (a) => a.finished.catch(() => null);

    // ① 光の剣が上から落ちて、カードに突き刺さる
    await fin(sword.animate([
      { transform: 'translateY(-50cqw) scale(1.3)', opacity: 0 },
      { transform: 'translateY(0.9cqw) scale(1)', opacity: 1, offset: 0.85 },
      { transform: 'translateY(0) scale(1)', opacity: 1 }
    ], { duration: 360, easing: 'cubic-bezier(0.55, 0, 1, 0.7)', fill: 'forwards' }));
    // 刺さった瞬間: 衝撃の輪・火花・閃光・画面の揺れ
    ring.animate([{ transform: 'scale(0.2)', opacity: 1 }, { transform: 'scale(3.6)', opacity: 0 }], { duration: 650, easing: 'ease-out' });
    aura.animate([{ opacity: 1 }, { opacity: 0.35 }], { duration: 700, fill: 'forwards' });
    cardEl.animate([{ filter: 'brightness(2.4)' }, { filter: 'brightness(1)' }], { duration: 500 });
    stage.animate([
      { transform: 'translate(0,0)' }, { transform: 'translate(-0.9cqw,0.6cqw)' }, { transform: 'translate(0.8cqw,-0.6cqw)' },
      { transform: 'translate(-0.5cqw,-0.4cqw)' }, { transform: 'translate(0,0)' }
    ], { duration: 300 });
    for (let i = 0; i < 16; i++) {
      const sp = mk('lx-spark');
      const a = (Math.PI * 2 * i) / 16 + Math.random() * 0.3, d = 6 + Math.random() * 9;
      sp.animate([
        { transform: 'translate(0,0) scale(1.3)', opacity: 1 },
        { transform: 'translate(' + (Math.cos(a) * d).toFixed(1) + 'cqw,' + (Math.sin(a) * d * 0.8).toFixed(1) + 'cqw) scale(0.2)', opacity: 0 }
      ], { duration: 600 + Math.random() * 300, easing: 'ease-out', fill: 'forwards' });
    }
    sword.animate([{ filter: 'brightness(2.2)' }, { filter: 'brightness(1)' }], { duration: 450 });
    await sleep(520);

    // ② 光の羽が、カードの左右に大きく広がる
    for (const w of [wingL, wingR]) {
      const flipY = w === wingL ? 1 : -1;
      w.animate([
        { transform: 'rotateY(' + (-25 * flipY) + 'deg) scale(0.15)', opacity: 0, filter: 'brightness(3)' },
        { transform: 'rotateY(0deg) scale(1.12)', opacity: 1, filter: 'brightness(1.6)', offset: 0.7 },
        { transform: 'rotateY(0deg) scale(1)', opacity: 1, filter: 'brightness(1)' }
      ], { duration: 560, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'forwards' });
    }
    await sleep(560);
    // 少し羽ばたく
    for (const w of [wingL, wingR]) {
      w.animate([{ transform: 'scale(1) scaleY(1)' }, { transform: 'scale(1.05) scaleY(1.07)' }, { transform: 'scale(1) scaleY(1)' }], { duration: 420, easing: 'ease-in-out', fill: 'forwards' });
    }
    await sleep(420);

    // ③ 羽が前へ閉じて、カードを包むように纏う
    const wrap = (w, sign) => w.animate([
      { transform: 'rotateY(0deg) scale(1)', opacity: 1 },
      { transform: 'rotateY(' + (140 * sign) + 'deg) scale(0.95)', opacity: 0.55, offset: 0.8 },
      { transform: 'rotateY(' + (140 * sign) + 'deg) scale(0.95)', opacity: 0.55 }
    ], { duration: 650, easing: 'cubic-bezier(0.5, 0, 0.2, 1)', fill: 'forwards' });
    wrap(wingL, 1); wrap(wingR, -1);
    await sleep(560);
    aura.animate([{ opacity: 1, transform: 'translate(-50%,-50%) scale(1.06)' }, { opacity: 0.6, transform: 'translate(-50%,-50%) scale(1)' }], { duration: 600, fill: 'forwards' });
    cardEl.animate([{ filter: 'brightness(1.9)' }, { filter: 'brightness(1)' }], { duration: 500 });
    await sleep(750);
  };
})();

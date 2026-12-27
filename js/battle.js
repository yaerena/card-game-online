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

  // ===== コスト =====
  // いまのカードには、ためしに1〜5のコストをランダムに振る(読み込むたびに決まり、同じカードは同じコスト)。
  // 本物のコストが決まったら、ここを差し替える
  const costTable = new Map();
  function cardCost(card) {
    if ((card.tags || []).includes('type_support')) return 0;   // サポートは、いつもコスト0
    if (card.cost != null) return card.cost;   // カードのデータに値があれば、それを使う
    if (!costTable.has(card.id)) costTable.set(card.id, 1 + Math.floor(Math.random() * 5));
    return costTable.get(card.id);
  }
  // ATK: ユニット同士の戦闘で比べる値。いまのカードにはまだ値がないので、ためしに1000〜5000をランダムに振る(読み込むたびに決まる)
  const noStat = (card) => /type_(spell|support|weapon)/.test((card.tags || []).join(','));   // スペル・サポート・ウェポンには、ATK/HPの値そのものがない
  const atkTable = new Map();
  function cardAtk(card) {
    if (card.atk != null) return card.atk;
    if (noStat(card)) return 0;
    if (!atkTable.has(card.id)) atkTable.set(card.id, (1 + Math.floor(Math.random() * 5)) * 1000);
    return atkTable.get(card.id);
  }
  // ヒット: ライフにアタックしたとき、相手のライフを減らす数。いまのカードにはまだ値がないので、すべて1にしてある
  const cardHit = (card) => (card.hit != null ? card.hit : 1);
  // ウェポン: ユニットの下に入り、カードに書かれた分だけATK(とヒット)が上がる。値は card.atkBonus / card.hitBonus(なければ仮にATK+1000)
  const isWeapon = (card) => (card.tags || []).includes('type_weapon');
  const weaponAtk = (card) => (card.atkBonus != null ? card.atkBonus : 1000);
  const weaponHit = (card) => (card.hitBonus != null ? card.hitBonus : 0);
  // 装備したときに出す、ステータスの説明(例: 「ATK -500 / HP +2000」)
  const weaponLabel = (card) => [weaponAtk(card) ? 'ATK ' + (weaponAtk(card) > 0 ? '+' : '') + weaponAtk(card) : '', card.hpBonus ? 'HP ' + (card.hpBonus > 0 ? '+' : '') + card.hpBonus : '', card.grantHaste ? '速攻' : ''].filter(Boolean).join(' / ');
  // HP: カードごとの体力。いまのカードにはまだ値がないので、ためしに1000〜5000をランダムに振る。受けたダメージは entry.damage にためる
  const hpTable = new Map();
  function cardHp(card) {
    if (card.hp != null) return card.hp;
    if (noStat(card)) return 0;
    if (!hpTable.has(card.id)) hpTable.set(card.id, (1 + Math.floor(Math.random() * 5)) * 1000);
    return hpTable.get(card.id);
  }
  // HPバー: カードの右上に、バーと数字で表示する
  // カードの真下に「ATK 500 / HP 700」と表示する(HPバーはなし)。増えたATK・HPは緑、減ったHPは赤で、変わったあとの数字を書く
  //   atk/hp = いまの値、baseAtk/baseHp = カードに書かれている元の値
  function setStat(el, atk, baseAtk, hp, baseHp) {
    const box = el.querySelector('.bf-stat');
    if (!box) return;
    const cls = (now, base) => now > base ? 'up' : now < base ? 'down' : '';
    box.innerHTML = '<span class="' + cls(atk, baseAtk) + '">ATK ' + atk + '</span><i class="sep">/</i><span class="' + cls(hp, baseHp) + '">HP ' + hp + '</span>';
  }
  const entryMaxHp = (entry) => cardHp(entry.card) + perGraveHp(entry) + (entry.hpPerm || 0) + (entry.weapons || []).reduce((n, w) => n + (w.hpBonus || 0), 0);   // hpPerm: 冥灯の墓守など、登場時に上がるHP
  const entryHp = (entry) => Math.max(0, entryMaxHp(entry) - (entry.damage || 0));
  // 「希望」など: 場にいる自分以外の特定種族ユニット1体につきATK上昇(card.atkPerOther = { race, per })
  const sideOfEntry = (entry) => ['own', 'opp'].find(sd => ['attack', 'standby'].some(z => fieldOf(sd)[z].includes(entry)));
  function perOtherAtk(entry) {
    const r = entry.card.atkPerOther, sd = r && sideOfEntry(entry);
    if (!sd) return 0;
    const n = ['attack', 'standby'].flatMap(z => fieldOf(sd)[z]).filter(e => e && e !== entry && getCardType(e.card) === 'normal' && (e.card.tags || []).includes(r.race)).length;
    return n * r.per;
  }
  // 冥灯の墓守など(card.graveRacePer = { race, atk, hp }): 自分の墓地にいる、その種族のカード1枚につき、ATK・HPが上がる(墓地の枚数に合わせて、いつも変わる)
  function graveRaceCount(entry) {
    const r = entry.card.graveRacePer, sd = r && sideOfEntry(entry);
    return sd ? (sd === 'own' ? ownGrave : oppGrave).filter(c => (c.tags || []).includes(r.race)).length : 0;
  }
  const perGraveAtk = (entry) => entry.card.graveRacePer ? graveRaceCount(entry) * (entry.card.graveRacePer.atk || 0) : 0;
  const perGraveHp = (entry) => entry.card.graveRacePer ? graveRaceCount(entry) * (entry.card.graveRacePer.hp || 0) : 0;
  const originsOf = (entry) => (entry.under || []).filter(u => u.isOrigin);   // 下に装備されたオリジン(裏向きのアニマ)も、ATKなどを上げる
  const entryAtk = (entry) => entry.atkZero ? 0 : Math.max(0, cardAtk(entry.card) + perOtherAtk(entry) + perGraveAtk(entry) + (entry.weapons || []).concat(originsOf(entry)).reduce((n, w) => n + weaponAtk(w), 0) + (entry.atkBoost || 0) + (entry.atkTurnBoost || 0) + (entry.atkPerm || 0));   // (愛人 entry.atkZero は、ずっとATK 0。ATKは、ウェポンで下がっても0未満にならない) atkTurnBoost: 闘志の角笛(自分のターン終了時に消える)。atkBoost: スペルによる一時的な上昇(次の自分のターンのスタンドフェイズで消える)
  const entryHit = (entry) => entry.card.noLifeDamage ? 0 : cardHit(entry.card) + (entry.weapons || []).concat(originsOf(entry)).reduce((n, w) => n + weaponHit(w), 0);
  // カードの絵・能力の文字: 絵(card.image)があれば絵を、なければ名前とコストを表示し、名前の下に能力(card.text)を文字で書く
  // 効果: 速効(召喚酔いを受けない) / 守護(アタックラインにいる間、相手はライフにアタックできない) / 挑発(アタックラインにいる間、相手はこのカード以外を攻撃対象にできない)
  const KEYWORDS = [['effect_haste', '速効'], ['effect_guard', '守護'], ['effect_taunt', '挑発'], ['effect_snipe', '狙撃']];
  const hasKw = (card, id) => (card.tags || []).includes(id);
  const newSick = (card) => gameActive && !hasKw(card, 'effect_haste');
  const lineHas = (side, id) => fieldOf(side).attack.some(e => e && hasKw(e.card, id));
  const tauntsOf = (side) => fieldOf(side).attack.filter(e => e && (hasKw(e.card, 'effect_taunt') || e.taunting));   // taunting: 影の使い魔の【いたずら】で、次の自分のスタンドフェイズまで挑発を得ている
  function decorateCard(el, card) {
    paintCard(el, card);
    const kws = KEYWORDS.filter(([id]) => hasKw(card, id)).map(([, label]) => label);
    if (kws.length) { const k = document.createElement('span'); k.className = 'bf-kw'; k.textContent = kws.join(' '); el.appendChild(k); }
    if (card.image) { el.style.backgroundImage = 'url("' + card.image + '")'; el.style.backgroundSize = 'cover'; el.classList.add('has-image'); }
    if (card.text) { const t = document.createElement('span'); t.className = 'bf-card-text'; t.textContent = card.text; el.appendChild(t); }
  }
  // 色の決まり: コストを払うには、そのカードと同じ色のマナが最低1つ含まれていること。
  // いまはカードに色が付いていないので、決まりだけ入れてある(色が決まったら ENFORCE_COLOR を true にする)
  const ENFORCE_COLOR = true;
  const colorsOf = (card) => (card.tags || []).filter(t => t.indexOf('color_') === 0 && t !== 'color_none');
  const sameColor = (card, manaCard) => colorsOf(card).some(c => colorsOf(manaCard).includes(c));
  // レスト中のマナ(pending)から、コストぶんの払うマナを選ぶ。払えないときは null
  function pickPayment(card, pending, cost) {
    if (pending.length < cost) return null;
    const picked = [];
    if (ENFORCE_COLOR && colorsOf(card).length) {
      const match = pending.find(m => sameColor(card, m.card));
      if (!match) return null;
      picked.push(match);
    }
    pending.forEach(m => { if (picked.length < cost && !picked.includes(m)) picked.push(m); });
    return picked;
  }
  const restedMana = () => manaCards.filter(m => m.tapped && !m.locked);

  // 自分の手札と場(テスト用の状態)。手札のカードを空いている場へドラッグすると召喚できる
  // ※ コストの支払い・カードの種類による置ける場所の違いは、まだ決まっていないので見ていない
  let handCards = [];
  const field = { attack: [], standby: [] };
  const draggedFrom = { cardId: null, card: null };   // いまドラッグしているカード(同名が複数あっても、ドラッグした1枚だけを扱う)

  function renderHand() {
    pvpTouch();
    const hand = document.getElementById('bfHand');
    hand.textContent = '';
    const mid = (handCards.length - 1) / 2;
    handCards.forEach((card, i) => {
      const el = document.createElement('div');
      el.className = 'bf-hand-card';
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      el.style.setProperty('--offset', i - mid);
      el.innerHTML = '<span class="bf-cost"></span><span class="bf-hand-number"></span><span class="bf-hand-name"></span><span class="bf-stat"></span>';
      el.querySelector('.bf-cost').textContent = cardCost(card);
      if (noStat(card)) el.querySelector('.bf-stat').remove();   // スペル・サポート・ウェポンは、ATK/HPを出さない
      else setStat(el, cardAtk(card), cardAtk(card), cardHp(card), cardHp(card));
      el.querySelector('.bf-hand-number').textContent = card.number;
      el.querySelector('.bf-hand-name').textContent = card.name;
      decorateCard(el, card);
      const sealed = card.sealed > 0;   // 封印中のカードは、手札から動かせない
      if (sealed) { el.classList.add('sealed'); const lock = document.createElement('span'); lock.className = 'bf-seal-label'; lock.textContent = '封印 あと' + card.sealed; el.appendChild(lock); if (card.sealAnim) { el.classList.add('seal-anim'); card.sealAnim = false; } }
      el.addEventListener('click', () => openCardZoom(card, { reveal: true }));
      // 手札のカードを、空いている場へドラッグすると召喚できる(マウス・タッチ画面どちらでも)
      if (!sealed) setupPointerDrag(el, {
        ghostParent: document.getElementById('battleStage'),
        targetAt: (under) => (canPlaceMana(card) && under.closest('#bfMana')) ||
          (canSummon() ? (card.sacrifice ? under.closest('.bf-slot[data-zone]') : isCastCard(card) ? (under.closest('#bfSpellFrame') || (isChainCard(card) && !chainSet && under.closest('#bfChain'))) : isWeapon(card) ? weaponTarget(under, card) : isEvolver(card) ? evolveTarget(card, under) : under.closest('.bf-slot[data-zone]:not(.filled)')) : null),
        onStart: () => {
          draggedFrom.cardId = card.id; draggedFrom.card = card; screen.classList.add('bf-dropping'); el.classList.add('dragging');
          if (canPlaceMana(card)) document.getElementById('bfMana').classList.add('mana-ready');
          if (isChainCard(card) && canSummon() && !chainSet) document.getElementById('bfChain').classList.add('chain-ready');
          if (isCastCard(card) && canSummon()) document.getElementById('bfSpellFrame').classList.remove('hidden');   // スペル/サポートは、中央の枠で離すと発動
        },
        onEnd: () => { document.getElementById('bfChain').classList.remove('chain-ready'); document.getElementById('bfSpellFrame').classList.add('hidden'); screen.classList.remove('bf-dropping'); el.classList.remove('dragging'); document.getElementById('bfMana').classList.remove('mana-ready'); },
        onHover: (next, prev) => {
          if (prev) prev.classList.remove('drop-target');
          if (next) next.classList.add('drop-target');
        },
        onDrop: (target) => card.sacrifice && target.dataset && target.dataset.zone ? summonSacrifice(card, target.dataset.zone, Number(target.dataset.index)) : target.id === 'bfMana' ? placeMana(card) : target.id === 'bfSpellFrame' ? castCard(card) : target.id === 'bfChain' ? setChain(card) : isWeapon(card) ? equipWeapon(card, target.dataset.zone, Number(target.dataset.index)) : isEvolver(card) ? evolveAce(card, target.dataset.zone, Number(target.dataset.index)) : summon(target.dataset.zone, Number(target.dataset.index))
      });
      hand.appendChild(el);
    });
  }

  // 自分の場(アタックライン・スタンバイライン)を描く。空いている枠には、手札のカードを落とせる
  const isCastCard = (card) => (card.tags || []).some(t => t === 'type_spell' || t === 'type_support');   // 場に置かず、発動するカード
  // メインフェイズ: レスト中のマナの数ぶんがコストになる。払うと、使ったマナを暗くしてロックする。払えなければ false
  // dryRun が true のときは、払えるかどうかだけを調べる(何も消費せず、メッセージも出さない)
  function payCost(card, dryRun) {
    if (!gameActive) return true;
    const cost = cardCost(card);
    const pending = restedMana();
    if (pending.length < cost) { if (!dryRun) flashNote('コストが足りません(必要 ' + cost + ' / レスト中のマナ ' + pending.length + ')'); return false; }
    const pay = pickPayment(card, pending, cost);
    if (!pay) { if (!dryRun) flashNote('このカードと同じ色のマナが、コストに必要です'); return false; }
    if (dryRun) return true;
    pay.forEach(m => { m.locked = true; });
    flash = null;
    renderMana();
    return true;
  }
  // スペル/サポートの発動: コストを払って中央の枠で離すと発動し、墓地へ行く(能力の中身は、あとで実装)
  // 回復: 一部のサポート/スペル(card.heal に回復量を書く)で、味方ユニット1体のHPを回復する(最大HPまで)
  async function healFlow(amount) {
    const list = ['attack', 'standby'].flatMap(z => field[z]).filter(e => e && (e.damage || 0) > 0);
    if (!list.length) { flashNote('回復できるユニットがいません'); return; }
    const entry = await pickBlocker('やめる(回復しない)', { title: '回復するユニットを選んでください', note: 'HPを ' + amount + ' 回復します。', list });
    if (!entry) return;
    const heal = Math.min(amount, entry.damage);
    entry.damage -= heal;
    renderField();
    floatHeal(entry, heal);
    flashNote(entry.card.name + ' のHPを ' + heal + ' 回復しました');
  }
  function floatHeal(entry, n, side, label) {
    const el = fieldEl(side || 'own', entry);
    if (!el) return;
    const stage = document.getElementById('battleStage');
    const sr = stage.getBoundingClientRect(), r = el.getBoundingClientRect();
    const t = document.createElement('div');
    t.className = 'bf-dmg heal';
    t.textContent = label || '+' + n;
    t.style.left = (r.left + r.width / 2 - sr.left) + 'px';
    t.style.top = (r.top + r.height / 3 - sr.top) + 'px';
    stage.appendChild(t);
    t.animate([{ transform: 'translate(-50%, 0) scale(0.6)', opacity: 0 }, { transform: 'translate(-50%, -1cqw) scale(1.2)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%, -3cqw) scale(1)', opacity: 0 }], { duration: 900 }).finished.catch(() => null).then(() => t.remove());
  }

  // ===== サポート13枚(闘志の角笛・英雄たちの道標・再編の号令・生命還元・知識の選別・生命の呼応/知識の追想/武器錬成・魔力の還流・生命の泉・禁則の足枷・生命転換・クイックチャージ) =====
  // 対象や、手札・マナの選択は、コストを払う前に済ませる(やめたら、カードは手札に残る)。選んだものは ctx に入れて、効果のときに使う。相手のCPUのデッキには入っていないので、いまは自分の側だけ
  const centerRectOf = (el) => { const r = el.getBoundingClientRect(); return { left: r.left + r.width / 2 - 30, top: r.top + r.height / 2 - 42, width: 60, height: 84 }; };
  // カードを画面の中央に並べて、1枚を選ぶ。選んだあと、全部元の場所へ戻る。選んだカード(やめたら null)を返す
  async function pickByCenter(cards, zoneEl, title, note, rects) {   // rects: 1枚ずつの元の場所(あれば、そこから直接出て、そこへ戻る)
    zoneEl.style.visibility = 'hidden';
    const rect = centerRectOf(zoneEl);
    try {
      const shown = await centerDraw(cards, rects || rect);
      const picked = await centerPick(shown, { title, note, cancelLabel: '使わない' });
      await Promise.all(shown.map((x, i) => centerToRect(x, rects ? rects[i] : rect, 550, i * 25)));
      return picked ? picked.card : null;
    } finally { zoneEl.style.visibility = ''; }
  }
  // 手札を、そのまま上に持ち上げて、タップして1枚を選ぶ(選べるのは、このカード以外)。やめたら null
  function pickHandLifted(card, title, note) {
    return new Promise(resolve => {
      const hand = document.getElementById('bfHand');
      const o = overlayEl(); o.textContent = ''; o.classList.add('top'); o.classList.remove('hidden');
      const box = document.createElement('div');
      box.className = 'bf-ask bf-ask-slim';
      box.innerHTML = '<div class="bf-ask-title"></div><div class="bf-ask-note"></div><div class="bf-ask-buttons"></div>';
      box.querySelector('.bf-ask-title').textContent = title;
      box.querySelector('.bf-ask-note').textContent = note;
      const none = document.createElement('button');
      none.type = 'button'; none.className = 'menu-btn back'; none.textContent = '使わない';
      box.querySelector('.bf-ask-buttons').appendChild(none);
      o.appendChild(box);
      const els = Array.from(hand.children);
      hand.classList.add('hand-pick');
      els.forEach((el, i) => { if (handCards[i] === card) el.classList.add('pick-dim'); else el.classList.add('pick-ok'); });
      const finish = (picked) => {
        window.removeEventListener('pointerdown', onDown, true);
        hand.classList.remove('hand-pick');
        els.forEach(el => el.classList.remove('pick-dim', 'pick-ok'));
        hideOverlay();
        resolve(picked);
      };
      const onDown = (event) => {
        const hit = document.elementFromPoint(event.clientX, event.clientY);
        const el = hit && hit.closest('.bf-hand-card.pick-ok');
        if (!el) return;
        event.stopPropagation(); event.preventDefault();
        const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };   // このあとのクリックで拡大表示が開かないようにする
        window.addEventListener('click', swallow, true);
        setTimeout(() => window.removeEventListener('click', swallow, true), 500);
        finish(handCards[els.indexOf(el)]);
      };
      window.addEventListener('pointerdown', onDown, true);
      none.addEventListener('click', () => finish(null));
    });
  }
  // 行き過ぎた愛: 破壊したユニットの能力を、別のユニットに引き継ぐ。引き継ぐのは、効果キーワード(挑発・守護・狙撃・速攻)と、退場時・エンドフェイズ時などの、持続する能力
  //   (登場時の効果と生贄は引き継がない)。entry.card を、能力を足したコピーに差し替える(コピーの元のカードは、非表示の _base に持つ)
  const INHERIT_KEYS = ['lifesteal', 'noLifeDamage', 'doubleVsDamaged', 'trickster', 'endPhase', 'onDestroy', 'onDestroyedByUnit', 'passive', 'atkPerOther', 'graveRacePer', 'ignoreFoeAbilities'];
  const INHERIT_TAGS = ['effect_taunt', 'effect_guard', 'effect_snipe', 'effect_haste'];
  const baseCardOf = (card) => card._base || card;
  function inheritAbilities(entry, srcCard) {
    const src = srcCard;
    const base = baseCardOf(entry.card);
    const copy = Object.assign({}, entry.card);
    Object.defineProperty(copy, '_base', { value: base, enumerable: false });
    INHERIT_KEYS.forEach(k => {
      if (src[k] == null) return;
      if (typeof src[k] === 'object' && typeof copy[k] === 'object' && copy[k]) copy[k] = Object.assign({}, src[k], copy[k]);
      else if (copy[k] == null) copy[k] = typeof src[k] === 'object' ? Object.assign({}, src[k]) : src[k];
    });
    copy.tags = (copy.tags || []).concat(INHERIT_TAGS.filter(t => (src.tags || []).includes(t) && !(copy.tags || []).includes(t)));
    entry.card = copy;
  }
  async function preChoose(card, ctx) {
    const c = card.onCast || {};
    if (!(c.turnAtk || c.bounce || c.shift || c.sacDraw || c.trashDraw || c.manaSwap || c.lifeSwap || c.lockOpp || c.manaToGraveThenGraveToHand || c.inheritAbilities)) return true;
    busy = true; updateDevButtons();
    const t = '「' + card.name + '」: ';
    try {
      const ownUnits = () => ['attack', 'standby'].flatMap(z => field[z]).filter(Boolean);
      const unit = (title, note, list, side) => pickBlocker('使わない', { title: t + title, note, list, side });
      if (c.turnAtk) { ctx.unit = await unit('ATKを上げるユニットを選んでください', 'ATK+' + c.turnAtk.amount + '(自分のターン終了時まで)。', ownUnits()); if (!ctx.unit) return false; }
      if (c.bounce) { ctx.unit = await unit('手札に戻すユニットを選んでください', '光っているユニットをタップします。', ownUnits()); if (!ctx.unit) return false; }
      if (c.inheritAbilities) {   // 行き過ぎた愛: 破壊するユニット → 能力を引き継ぐユニット(別のユニット)の順に選ぶ
        ctx.unit = await unit('破壊するユニットを選んでください', 'このユニットを破壊して、持っている能力を、次に選ぶユニットに引き継ぎます。', ownUnits());
        if (!ctx.unit) return false;
        ctx.unit2 = await unit('能力を引き継ぐユニットを選んでください', '「' + ctx.unit.card.name + '」の能力(挑発などの効果、退場時・エンドフェイズ時の効果)を、場にいる間ずっと引き継ぎます。', ownUnits().filter(e => e !== ctx.unit));
        if (!ctx.unit2) return false;
      }
      if (c.sacDraw) { ctx.unit = await unit('破壊するユニットを選んでください', '破壊して、' + c.sacDraw.draw + '枚ドローします。', ownUnits()); if (!ctx.unit) return false; }
      if (c.lockOpp) { ctx.unit = await unit('移動不可にする相手のユニットを選んでください', '次の相手のターン終了まで、自主的な移動ができなくなります。', ['attack', 'standby'].flatMap(z => oppField[z]).filter(Boolean), 'opp'); if (!ctx.unit) return false; }
      if (c.shift) {
        ctx.unit = await unit('移動させるユニットを選んでください', 'アタックラインとスタンバイラインの間を移動します。', ownUnits());
        if (!ctx.unit) return false;
        const tz = zoneOf(ctx.unit) === 'attack' ? 'standby' : 'attack';
        ctx.dest = await pickEmptySlot(t + '移動先の枠を選んでください(ユニットがいれば入れ替わります)', field[tz].map((_, i) => ({ zone: tz, index: i })));
      }
      if (c.trashDraw) { ctx.handCard = await pickHandLifted(card, t + '墓地に置く手札を選んでください', '手札のカードをタップします。選んだ1枚を墓地に置いて、' + c.trashDraw.draw + '枚ドローします。'); if (!ctx.handCard) return false; }
      if (c.lifeSwap) { ctx.handCard = await pickHandLifted(card, t + 'ライフと入れ替える手札を選んでください', '手札のカードをタップします。選んだ1枚がライフに置かれ、ライフのカード1枚が手札に入ります。'); if (!ctx.handCard) return false; }
      if (c.manaSwap) {
        ctx.handCard = await pickHandLifted(card, t + 'マナと交換する手札を選んでください', '手札のカードをタップします。このあと、交換するマナゾーンのカードを選びます。');
        if (!ctx.handCard) return false;
        const manaEls = Array.from(document.querySelectorAll('#bfMana .bf-mana-card'));
        const mc = await pickByCenter(manaCards.map(m => m.card), document.getElementById('bfMana'), t + '交換するマナゾーンのカードを選んでください', '手札の「' + ctx.handCard.name + '」と交換します。', manaEls.map(e => e.getBoundingClientRect()));
        if (!mc) return false;
        ctx.mana = manaCards.find(m => m.card === mc);
      }
      if (c.manaToGraveThenGraveToHand) {   // 影の奪還: 墓地に送るマナを1枚選ぶ
        const mc = await pickByCenter(manaCards.map(m => m.card), document.getElementById('bfMana'), t + '墓地に送るマナゾーンのカードを選んでください', '選んだ1枚を墓地に送り、そのあと墓地から' + c.manaToGraveThenGraveToHand.take + '枚を手札に加えます。');
        if (!mc) return false;
        ctx.mana = manaCards.find(m => m.card === mc);
      }
      return true;
    } finally { busy = false; updateDevButtons(); }
  }
  async function searchDeckByCost(card, e, wait) {   // スペル・サポートの効果: コスト以下のカードを探す(登場時のサーチ searchDeck とは別物)
    const run = runId;
    const typeName = { type_unit: 'ユニット', type_spell: 'スペル', type_weapon: 'ウェポン' }[e.type] || 'カード';
    const testPlay = !gameActive || !ownDeck.length;   // テストプレイは本物の山札がないので、カード一覧から探す
    const dc0 = deckCount;                            // 山札の枚数は、表示している枚数をもとに増減させる(テストでは、本物の山札の枚数と一致しないため)
    const pool = testPlay ? CARDS.map(c => Object.assign({}, c)) : ownDeck;
    const cands = pool.filter(c => (c.tags || []).includes(e.type) && cardCost(c) <= e.maxCost);
    if (!cands.length) { flashNote(card.name + ' の効果: 山札に、コスト' + e.maxCost + '以下の' + typeName + 'がありません'); }
    else {
      if (!testPlay) { deckCount = Math.max(0, dc0 - cands.length); updateDeck(); }   // 候補は山札から出して、画面の中央に並べる
      cueLook(cands.length);
      const shown = await centerDraw(cands, deckTopRect());
      if (run !== runId) return;
      const picked = await centerPick(shown, { title: '「' + card.name + '」: 山札のコスト' + e.maxCost + '以下の' + typeName, note: '手札に加える1枚を選んでください(相手に公開されます)。', cancelLabel: false });
      if (run !== runId) return;
      flashNote('相手に「' + picked.card.name + '」を公開しました');
      if (pvp) pvpSend({ t: 'cue', k: 'cast', kind: '公開', c: cardPack(picked.card) });
      shown.forEach(x => { if (x.fly) x.fly.style.visibility = 'hidden'; });   // 並んだ候補は、公開の表示のあいだだけ隠す
      await castVisual(picked.card, '公開');                    // スペルの発動と同じように、公開するカードを画面の中央に出す
      shown.forEach(x => { if (x.fly) x.fly.style.visibility = ''; });
      if (run !== runId) return;
      const i = ownDeck.indexOf(picked.card); if (!testPlay && i >= 0) ownDeck.splice(i, 1);
      cueLookEnd('hand', 1);
      await Promise.all([centerToHand(picked), ...shown.filter(x => x !== picked).map((x, k) => centerToRect(x, deckTopRect(), 650, k * 40))]);
      if (run !== runId) return;
    }
    if (!testPlay) { deckCount = Math.max(0, dc0 - (cands.length ? 1 : 0)); updateDeck(); }   // 手札に加えた1枚ぶんだけ減る
    if (!testPlay && ownDeck.length > 1) { ownDeck = shuffled(ownDeck); await shuffleOwn(); }   // 山札はシャッフルする
  }
  async function newSupportEffects(card, c, wait, ctx) {
    const unit = ctx.unit;
    const alive = (u) => u && ['attack', 'standby'].some(z => field[z].includes(u));
    if (c.turnAtk) {
      if (!alive(unit)) { flashNote(card.name + ' の効果: 対象のユニットがいなくなりました'); return; }
      unit.atkTurnBoost = (unit.atkTurnBoost || 0) + c.turnAtk.amount;
      renderField();
      flashNote(unit.card.name + ' のATKが +' + c.turnAtk.amount + ' されました(ターン終了時まで)');
      await wait(600);
    }
    if (c.bounce) {
      if (!alive(unit)) { flashNote(card.name + ' の効果: 対象のユニットがいなくなりました'); return; }
      const loc = locate('own', unit);
      field[loc.zone][loc.index] = null;
      const type = getCardType(unit.card);
      if (type === 'anima') { animaHome = true; refreshOwnAnima(); }                       // アニマは、アニマゾーンへ戻る
      else if (handCards.length < MAX_HAND) cardToHand('own', unit.card);
      else { cardToGrave('own', unit.card); flashNote('手札がいっぱいなので、' + unit.card.name + ' は墓地へ置かれました'); }
      const mate = unit.engaged;
      if (mate) { unit.engaged = null; mate.engaged = null; }
      (unit.weapons || []).concat(unit.under || []).forEach(w => {                            // 下に入っていたカードは墓地へ(エンゲージリングは、ユニットと一緒に手札へ戻る)
        if (w.isOrigin) { animaHome = true; refreshOwnAnima(); }
        else if (w.pairEquip && mate && handCards.length < MAX_HAND) cardToHand('own', w);
        else cardToGrave('own', w);
      });
      if (mate && alive(mate)) {                                                            // 相方は、相方がいなくなったので破壊される
        flashNote('エンゲージリングの絆: ' + mate.card.name + ' は相方がいなくなったので、破壊されます');
        await wait(600);
        await destroyUnit('own', mate);
      }
      renderField(); updateDevButtons();
      flashNote(unit.card.name + ' を手札に戻しました');
      await wait(600);
      await leaveWithMate('own', unit);   // 愛人の絆: 一緒に場を離れる
    }
    if (c.shift) {
      if (!alive(unit) || !ctx.dest) return;
      const loc = locate('own', unit);
      await moveField(loc.zone, loc.index, ctx.dest.zone, ctx.dest.index, true);
    }
    if (c.sacDraw) {
      if (!alive(unit)) { flashNote(card.name + ' の効果: 対象のユニットがいなくなりました'); return; }
      await destroyUnit('own', unit);
      await drawCards('own', card, c.sacDraw.draw, wait);
    }
    if (c.trashDraw) {
      const h = ctx.handCard;
      if (h && handCards.includes(h)) {
        handCards = handCards.filter(x => x !== h);
        cardToGrave('own', h); renderHand(); updateDevButtons();
        flashNote(h.name + ' を墓地に置きました');
        await wait(500);
      }
      await drawCards('own', card, c.trashDraw.draw, wait);
    }
    if (c.inheritAbilities) {
      const src = ctx.unit, dst = ctx.unit2;
      const alive = (u) => u && ['attack', 'standby'].some(z => field[z].includes(u));
      if (!alive(src) || !alive(dst)) { flashNote(card.name + ' の効果: 対象のユニットがいなくなりました'); return; }
      const srcCard = src.card, dstName = dst.card.name;
      flashNote(card.name + ' の効果: ' + srcCard.name + ' を破壊して、能力を ' + dstName + ' に引き継ぎます');
      await wait(500);
      const saved = (await destroyUnit('own', src)) === false;   // 不滅などで、破壊されなかったときは、引き継がない
      if (saved) { flashNote(srcCard.name + ' は破壊されなかったので、能力は引き継がれません'); return; }
      if (!alive(dst)) { flashNote(dstName + ' が場を離れたので、能力は引き継がれません'); return; }
      inheritAbilities(dst, srcCard);
      renderField();
      floatHeal(dst, 0, 'own', '能力を引き継いだ');
      flashNote(dstName + ' は、' + srcCard.name + ' の能力を引き継ぎました');
      await wait(700);
    }
    if (c.search) await searchDeckByCost(card, c.search, wait);
    if (c.manaSwap) {
      const h = ctx.handCard, m = ctx.mana;
      if (h && m && handCards.includes(h) && manaCards.includes(m)) {
        const old = m.card;
        m.card = h;                                         // マナのレスト/スタンドの状態は、そのまま
        handCards = handCards.filter(x => x !== h);
        handCards.push(old);
        renderHand(); renderMana(); updateDevButtons();
        flashNote('手札の ' + h.name + ' とマナの ' + old.name + ' を交換しました');
        await wait(600);
      }
    }
    if (c.lockOpp) {
      if (unit && ['attack', 'standby'].some(z => oppField[z].includes(unit))) {
        if (pvp) { const z = oppField.attack.includes(unit) ? 'attack' : 'standby'; pvpSend({ t: 'cmd', n: 'lock', zone: z, index: oppField[z].indexOf(unit) }); }
        else unit.moveLock = true;
        renderOppField();
        flashNote('相手の ' + unit.card.name + ' は、次の相手のターン終了まで移動できません');
        await wait(600);
      }
    }
    if (c.lifeSwap) {
      const h = ctx.handCard;
      if (h && handCards.includes(h) && ownLife.length) {
        const i = ownLife.length - 1, taken = ownLife[i];  // いちばん上のライフ
        ownLife[i] = h;
        handCards = handCards.filter(x => x !== h);
        handCards.push(taken);
        renderHand(); updateDevButtons();
        flashNote('手札の ' + h.name + ' をライフに置いて、ライフの ' + taken.name + ' を手札に加えました');
        await wait(600);
      }
    }
    if (c.quickCharge && manaCards.length < MANA_MAX) {
      manaCards.push({ card, tapped: false, locked: false, quick: true });   // スタンド状態で置かれる。そのターンの終了時に墓地へ
      renderMana();
      const last = document.querySelector('#bfMana .bf-mana-card:last-child');
      if (last) last.classList.add('pop');
      flashNote(card.name + ' が、マナゾーンに置かれました(このターンだけ使えます)');
      await wait(500);
    }
  }
  async function castCard(card) {
    if (!canSummon() || !handCards.includes(card)) return;
    if (!tutOk('cast')) { flashNote('いまは、案内のとおりに操作してください'); return; }
    const isSupport = card.tags.includes('type_support');
    if (isSupport && gameActive && turn.supportUsed) { flashNote('サポートは1ターンに1枚までです'); return; }
    const blocked = castBlockedReason(card);          // 使える条件(例: エーススペックが場にいる)を、コストを払う前に確認する
    if (blocked) { flashNote(blocked); return; }
    if (!payCost(card, true)) { payCost(card); return; }   // 払えないときは、理由を表示して終わる(ここでは何も消費しない)
    let target = null;
    const buff = card.onCast && card.onCast.atkBuff;
    if (buff) {                                       // 対象を選ぶ。やめたら、コストは払わず、カードは手札に残る
      busy = true; updateDevButtons();
      try { target = await pickBlocker('使わない', { title: '「' + card.name + '」: ATKを上げるユニットを選んでください', note: '光っているユニットをタップします。ATK+' + buff.amount + '(次の自分のターンまで)。', list: buffTargets(buff) }); }
      finally { busy = false; updateDevButtons(); }
      if (!target) return;
    }
    const ctx = { target };
    if (await preChoose(card, ctx) === false) return;   // 対象や、手札・マナの選択。やめたら、コストは払わず、カードは手札に残る
    if (!payCost(card)) return;
    if (isSupport && gameActive) turn.supportUsed = true;
    missionCount('cast');
    handCards = handCards.filter(c => c !== card);
    draggedFrom.cardId = null; draggedFrom.card = null;
    screen.classList.remove('bf-dropping');
    renderHand();
    updateDevButtons();
    await playCast(card, card.tags.includes('type_support') ? 'サポート' : 'スペル', sleep, ctx);
  }
  // 発動の演出と効果(手札からの発動も、チェーンの発動も同じ)。発動したカードは墓地へ行く
  async function castVisual(card, kind, during) {   // during: 出したまま途中で行う処理(選択など)。終わるまでカードを出したままにする
    const stage = document.getElementById('battleStage');
    const cast = document.createElement('div');
    cast.className = 'bf-cast';
    cast.innerHTML = '<div class="bf-cast-kind"></div><div class="bf-cast-frame"><div class="bf-cast-card"><span class="bf-cost"></span><span class="bf-hand-number"></span><span class="bf-hand-name"></span></div></div>';   // 名前だけでなく、カードそのものを大きく出す
    cast.querySelector('.bf-cast-kind').textContent = kind;
    const cc = cast.querySelector('.bf-cast-card');
    cc.querySelector('.bf-cost').textContent = cardCost(card);
    cc.querySelector('.bf-hand-number').textContent = card.number;
    cc.querySelector('.bf-hand-name').textContent = card.name;
    decorateCard(cc, card);
    stage.appendChild(cast);
    if (during) {
      await cast.animate([
        { transform: 'translate(-50%, -50%) scale(0.6)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 }
      ], { duration: 300, fill: 'forwards' }).finished.catch(() => null);
      let result;
      try { result = await during(); } finally { /* 選び終わったら閉じる */ }
      await cast.animate([
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        { transform: 'translate(-50%, -50%) scale(1.15)', opacity: 0 }
      ], { duration: 300, fill: 'forwards' }).finished.catch(() => null);
      cast.remove();
      return result;
    }
    await cast.animate([
      { transform: 'translate(-50%, -50%) scale(0.6)', opacity: 0 },
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.2 },
      { transform: 'translate(-50%, -50%) scale(1.04)', opacity: 1, offset: 0.75 },
      { transform: 'translate(-50%, -50%) scale(1.15)', opacity: 0 }
    ], { duration: 1100 }).finished.catch(() => null);
    cast.remove();
  }
  async function playCast(card, kind, wait, ctx, side) {
    side = side || 'own';
    if (pvp && side === 'own') pvpSend({ t: 'cue', k: 'cast', kind, c: cardPack(card) });   // 相手にも、発動を見せる
    await castVisual(card, kind);
    const graveLater = !!(card.onCast && card.onCast.graveToMana);   // 魔力回収の護符は、マナにカードを置いたあとで墓地へ送る
    if (!graveLater && !(card.onCast && card.onCast.quickCharge && (side === 'own' ? manaCards : oppMana).some(m => m.card === card))) cardToGrave(side, card);   // クイックチャージは、墓地ではなくマナゾーンへ
    flashNote((side === 'own' ? '' : '相手が ') + card.name + ' を発動しました');
    if (card.heal && side === 'own') await healFlow(card.heal);
    if (card.onCast && side !== 'own') await castEffect(side, card, wait, ctx);
    else if (card.onCast) {                      // 効果が終わるまで、ほかの操作を止める
      const run = runId;
      busy = true; updateDevButtons();
      try { await castEffect('own', card, wait, ctx); }
      finally { if (run === runId) { busy = false; updateDevButtons(); } }
    }
    if (kind === 'チェーン' && card.onCast && card.onCast.negateAttack) attackNegated = true;
    if (graveLater) cardToGrave(side, card);
  }

  // ===== チェーン =====
  // アニマの上のチェーンゾーンに、チェーンを持つスペルを裏向きで1枚だけセットできる。セットにも発動と同じコストを払う。
  // セット中のカードは、相手のアタックに対して、コストなしで発動できる。自分のカードは、クリックでいつでも見られる(相手には見えない)
  let chainSet = null, oppChainSet = null;
  let attackNegated = false;   // チェーンで「アタックの無効化」が発動したとき true。アタックの処理が、発動の直前に false にして、直後に確かめる
  const isChainCard = (card) => (card.tags || []).includes('type_spell') && (card.tags || []).includes('effect_chain');
  function renderChain(justSet) {
    pvpTouch();
    [['bfChainSlot', chainSet, true], ['oppChainSlot', oppChainSet, false]].forEach(([id, card, own]) => {
      const slot = document.getElementById(id);
      slot.textContent = '';
      slot.onclick = null;
      slot.classList.toggle('filled', !!card);
      slot.classList.toggle('facedown', !!card);
      slot.title = card ? (own ? 'セット中のチェーン(クリックで見る)' : 'セットされたカード') : '';
      if (card && own) slot.onclick = () => openCardZoom(card, { reveal: true, noFlip: true });
      if (card && justSet === id) {   // セットしたときは、ふつうの召喚と同じ演出で置く
        slot.classList.add('summoning');
        slot.addEventListener('animationend', () => slot.classList.remove('summoning'), { once: true });
      }
    });
  }
  async function setChain(card) {
    if (!canSummon() || !handCards.includes(card) || !isChainCard(card)) return;
    if (!tutOk('chain')) { flashNote('いまは、案内のとおりに操作してください'); return; }
    if (chainSet) { flashNote('チェーンゾーンには1枚しかセットできません'); return; }
    if (!payCost(card)) return;
    handCards = handCards.filter(c => c !== card);
    draggedFrom.cardId = null; draggedFrom.card = null;
    chainSet = card;
    renderHand();
    renderChain('bfChainSlot');
    updateDevButtons();
    flashNote(card.name + ' をチェーンにセットしました');
    tutEvent('chainset');
  }
  // 相手のアタックに、セット中のチェーンを発動するか聞く。発動したら true
  async function offerChain(S, attackerName, targetName) {
    if (!chainSet) return false;
    const card = chainSet;
    tutEvent('chainprompt');
    const use = await S(askChoice('チェーン', '相手の「' + attackerName + '」が' + targetName + 'にアタックします。セットしている「' + card.name + '」を発動しますか?', [['発動する', true], ['発動しない', false]]));
    if (!use) return false;
    chainSet = null;
    renderChain();
    tutEvent('chainused');
    missionCount('cast');
    await S(playCast(card, 'チェーン', (ms) => S(sleep(ms))));
    return true;
  }
  // エーススペック: コストを払って、場にある「進化前ユニット」(card.evolveFrom)の上に重ねて進化召喚する。進化前のユニットは下に入る
  const isAce = (card) => getCardType(card) === 'ace';
  // 進化召喚するカード: エーススペック(evolveFrom)と、ユニットの進化(evolveUnit: { from: 進化前のid, exile: { id, n } = 墓地から除外するカード })
  const isEvolver = (card) => isAce(card) || !!card.evolveUnit;
  const evolveFromId = (card) => card.evolveFrom || (card.evolveUnit && card.evolveUnit.from);
  const exileShort = (card) => { const x = card.evolveUnit && card.evolveUnit.exile; return x ? Math.max(0, x.n - ownGrave.filter(c => c.id === x.id).length) : 0; };
  function evolveTarget(card, under) {
    const slot = under.closest('#bfAttack .bf-slot.filled, #bfStandby .bf-slot.filled');
    const entry = slot && field[slot.dataset.zone][Number(slot.dataset.index)];
    return entry && evolveFromId(card) && entry.card.id === evolveFromId(card) ? slot : null;
  }
  async function evolveAce(card, zone, index) {
    const old = field[zone][index];
    if (!old || !canSummon() || !handCards.includes(card) || card.sealed > 0 || old.card.id !== evolveFromId(card)) return;
    if (card.evolveUnit && exileShort(card) > 0) { flashNote('墓地に「' + CARDS.find(c => c.id === card.evolveUnit.exile.id).name + '」が' + card.evolveUnit.exile.n + '体必要です(あと' + exileShort(card) + '体)'); return; }
    let exiles = null;
    if (card.evolveUnit) {   // 除外する墓地のカードを選ぶ(光っているカードが対象)
      const x = card.evolveUnit.exile;
      draggedFrom.cardId = null; draggedFrom.card = null;
      screen.classList.remove('bf-dropping');
      busy = true;
      exiles = await pickGraveExile(card.name + ' の進化', '除外する「' + CARDS.find(c => c.id === x.id).name + '」を' + x.n + '枚選んでください', ownGrave.slice(), c => c.id === x.id, x.n);
      busy = false;
      if (!exiles) { renderHand(); return; }
      if (!canSummon() || !handCards.includes(card)) return;
    }
    if (!payCost(card)) return;
    handCards = handCards.filter(c => c !== card);
    draggedFrom.cardId = null; draggedFrom.card = null;
    screen.classList.remove('bf-dropping');
    renderHand();
    busy = true; updateDevButtons();
    if (card.evolveUnit) {   // 墓地から指定のカードを除外する(墓地には残らない)
      const x = card.evolveUnit.exile;
      exiles.forEach(g => removeFromGrave('own', g));
      flashNote('墓地から「' + CARDS.find(c => c.id === x.id).name + '」を' + x.n + '体、除外しました');
    } else await aceCutin(card);   // 画面いっぱいに、固有演出つきで登場
    field[zone][index] = { card, rested: old.rested, sick: newSick(card), damage: 0, weapons: old.weapons || [], under: [baseCardOf(old.card)].concat(old.under || []) };
    if (old.engaged) { field[zone][index].engaged = old.engaged; old.engaged.engaged = field[zone][index]; }   // エンゲージリングの絆は、進化しても続く
    renderField({ zone, index, ace: !card.evolveUnit });
    missionCount('summon');
    flashNote(old.card.name + ' が ' + card.name + ' に進化しました');
    if (card.enter) { const run = runId; try { await onEnter('own', card, sleep); } catch (err) { console.error(err); } if (run !== runId) return; }   // 進化したユニットの登場時の効果
    busy = false; updateDevButtons();
  }
  // エーススペック登場の演出: 暗転 → 光の筋が回る → 大きなカードが叩きつけられ、画面が揺れて閃光 → 名前が出て、盤面へ
  async function aceCutin(card, label, remote) {
    if (pvp && !remote) pvpSend({ t: 'cue', k: 'ace', label, c: cardPack(card) });
    const stage = document.getElementById('battleStage');
    const fx = document.createElement('div');
    fx.className = 'bf-ace-fx';
    fx.innerHTML = '<div class="bf-ace-flash"></div>' +
      '<div class="bf-ace-card"><div class="bf-ace-label">ACE SPECIAL</div><div class="bf-ace-num"></div><div class="bf-ace-name"></div><div class="bf-ace-text"></div></div>';
    fx.querySelector('.bf-ace-num').textContent = card.number;
    if (label) fx.querySelector('.bf-ace-label').textContent = label;
    fx.querySelector('.bf-ace-name').textContent = card.name;
    fx.querySelector('.bf-ace-text').textContent = card.text || '';
    if (card.image) { const ce = fx.querySelector('.bf-ace-card'); ce.classList.add('has-image'); ce.style.backgroundImage = 'url("' + card.image + '")'; }   // 絵があるカードは、絵を大きく出す
    stage.appendChild(fx);
    const cardEl = fx.querySelector('.bf-ace-card'), flashEl = fx.querySelector('.bf-ace-flash');
    fx.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, fill: 'forwards' });
    await sleep(200);
    cardEl.animate([
      { transform: 'translate(-50%,-50%) translateY(-60cqw) scale(2.6)', opacity: 0 },
      { transform: 'translate(-50%,-50%) translateY(0) scale(1)', opacity: 1, offset: 0.55, easing: 'ease-in' },
      { transform: 'translate(-50%,-50%) scale(1.12)', offset: 0.7 },
      { transform: 'translate(-50%,-50%) scale(1)' }
    ], { duration: 550, fill: 'forwards' });
    await sleep(300);   // 叩きつけられた瞬間に、閃光と画面の揺れ
    flashEl.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 500 });
    stage.animate([
      { transform: 'translate(0,0)' }, { transform: 'translate(-1.1cqw,0.7cqw)' }, { transform: 'translate(1cqw,-0.8cqw)' },
      { transform: 'translate(-0.7cqw,-0.5cqw)' }, { transform: 'translate(0.5cqw,0.4cqw)' }, { transform: 'translate(0,0)' }
    ], { duration: 350 });
    await sleep(800);
    await fx.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).finished.catch(() => null);
    fx.remove();
  }
  // ウェポンを場のユニットに重ねて置くと、そのユニットの下に入り、書かれた分だけ能力値が上がる
  // 通常のウェポンは、エーススペックには装備できない
  function raceLabel(id) { for (const g of TAG_GROUPS) { const t = g.tags.find(t => t.id === id); if (t) return t.label; } return id; }
  // エンゲージリング(card.pairEquip): 手札にリングが2枚あって、装備できる愛執が自分の場に2体以上いるときだけ、2枚同時に装備できる
  const ringReady = (card) => handCards.filter(c => c.id === card.id).length >= 2
    && ['attack', 'standby'].flatMap(z => field[z]).filter(e => e && basicEquip(card, e)).length >= 2;
  const basicEquip = (card, entry) => !!entry && getCardType(entry.card) !== 'ace' && !(entry.weapons || []).length
    && (!card.equipRace || (entry.card.tags || []).includes(card.equipRace));   // 装備できる種族が決まっているウェポンは、その種族だけ
  function canEquip(card, entry) {
    if (card.pairEquip) return ringReady(card) && basicEquip(card, entry);
    return basicEquip(card, entry);
  }
  function weaponTarget(under, card) {
    const slot = under.closest('#bfAttack .bf-slot.filled, #bfStandby .bf-slot.filled');
    const entry = slot && field[slot.dataset.zone][Number(slot.dataset.index)];
    return card ? (canEquip(card, entry) ? slot : null) : (entry && getCardType(entry.card) !== 'ace' && !(entry.weapons || []).length ? slot : null);   // ウェポンは、ユニット1体につき1枚まで
  }
  // エンゲージリング: 1枚目を落とした愛執と、2枚目の愛執(自分で選ぶ)に、2枚同時に装備する。コストは2枚分(12)
  async function equipPair(card, zone, index) {
    const a = field[zone][index];
    const reset = () => { draggedFrom.cardId = null; draggedFrom.card = null; screen.classList.remove('bf-dropping'); renderHand(); };
    const other = handCards.find(c => c.id === card.id && c !== card);
    if (!a || !other) { reset(); return; }
    const pseudo = Object.assign({}, card, { cost: cardCost(card) * 2 });   // 2枚分のコスト
    if (!payCost(pseudo, true)) { payCost(pseudo); reset(); return; }
    busy = true; updateDevButtons();
    let b = null;
    try {
      b = await pickBlocker('やめる', { title: '「' + card.name + '」: もう1体の「愛執」を選んでください', note: '2枚同時に装備します(コスト' + pseudo.cost + ')。' + a.card.name + ' と、あと1体を選びます。', list: ['attack', 'standby'].flatMap(z => field[z]).filter(e => e && e !== a && basicEquip(card, e)) });
    } finally { busy = false; updateDevButtons(); }
    if (!b || !payCost(pseudo)) { reset(); return; }
    handCards = handCards.filter(c => c !== card && c !== other);
    a.weapons = (a.weapons || []).concat(card);
    b.weapons = (b.weapons || []).concat(other);
    a.engaged = b; b.engaged = a;
    reset();
    updateDevButtons();
    renderField();
    const loc = (e) => locate('own', e);
    await Promise.all([a, b].map((e, i) => { const l = loc(e); return l ? slideWeaponUnder(l.zone, l.index, i ? other : card, (e.under || []).length + e.weapons.length) : null; }));
    renderField();
    flashNote(a.card.name + ' と ' + b.card.name + ' に、' + card.name + ' を装備しました(ATK・HPが ' + weaponLabel(card) + ')');
  }
  function equipWeapon(card, zone, index) {
    if (card.pairEquip) return equipPair(card, zone, index);
    const entry = field[zone][index];
    if (!entry || getCardType(entry.card) === 'ace' || !canSummon() || !handCards.includes(card)) return;
    if (card.equipRace && !(entry.card.tags || []).includes(card.equipRace)) { flashNote(card.name + ' は ' + raceLabel(card.equipRace) + ' にしか装備できません'); return; }
    if ((entry.weapons || []).length) { flashNote(entry.card.name + ' には、すでにウェポンが装備されています(1体につき1枚まで)'); return; }
    if (!payCost(card)) return;
    handCards = handCards.filter(c => c !== card);
    (entry.weapons = entry.weapons || []).push(card);
    if (card.grantHaste) entry.sick = false;   // スピードパッチ: 速攻を与える(召喚したてでも、すぐにアタックできる)
    draggedFrom.cardId = null; draggedFrom.card = null;
    screen.classList.remove('bf-dropping');
    renderHand();
    updateDevButtons();
    renderField({ zone, index, noEntrance: true });
    slideWeaponUnder(zone, index, card, (entry.under || []).length + entry.weapons.length);
    flashNote(entry.card.name + ' に ' + card.name + ' を装備(' + weaponLabel(card) + ')');
  }
  // 装備の演出: ウェポンのカードが、ユニットのすぐ右横から、ユニットの真下へ横から滑り込む(通常のカードはその場に置かれる)
  //   終わると、ユニットの下に少しずれて重なった(影の)表示になる。n は、下に重なる何枚目か
  function slideWeaponUnder(zone, index, card, n, facedown, side) {
    // 相手の場のカードは180度回っているので、同じ動きでも、見た目は反対(自分から見て左側から)になる
    const box = document.getElementById(side === 'opp' ? (zone === 'attack' ? 'oppAttack' : 'oppStandby') : (zone === 'attack' ? 'bfAttack' : 'bfStandby'));
    const el = box && box.children[index];
    if (!el) return Promise.resolve();
    let fly;
    if (facedown) { fly = document.createElement('div'); fly.className = 'bf-slot filled facedown'; }   // オリジン: 裏向きで入る
    else { fly = makeFieldCard(card); fly.classList.remove('rested'); }
    // style 全体を上書きすると、カードの絵(背景画像)まで消えるので、位置と大きさだけを設定する
    Object.assign(fly.style, { position: 'absolute', pointerEvents: 'none', zIndex: '1', margin: '0', left: el.offsetLeft + 'px', top: el.offsetTop + 'px', width: el.offsetWidth + 'px', height: el.offsetHeight + 'px' });
    const prevZ = el.style.zIndex;
    el.classList.add('wp-hold');   // 滑り込みが終わるまで、影の表示は隠す
    el.style.zIndex = 2;
    box.appendChild(fly);
    const dx = 0.55 * n + 'cqw', dy = 0.75 * n + 'cqw';
    return fly.animate([
      { transform: 'translate(112%, ' + dy + ')', opacity: 1 },
      { transform: 'translate(112%, ' + dy + ')', opacity: 1, offset: 0.2 },
      { transform: 'translate(' + dx + ', ' + dy + ')', opacity: 1 }
    ], { duration: 650, easing: 'ease-in-out', fill: 'forwards' }).finished.catch(() => null).then(() => {
      fly.remove();
      el.classList.remove('wp-hold');
      el.style.zIndex = prevZ;
    });
  }
  // デイリーミッションの記録。本番の対戦中だけ数える(チュートリアルや、ゲーム開始前のテストプレイは数えない)
  function missionCount(key, n) {
    if (!gameActive || TUT.on || !window.addDailyProgress) return;
    window.addDailyProgress(key, n || 1);
  }
  // 生贄召喚(card.sacrifice: 生贄にするユニットの数): 自分の場のユニットを生贄にして、召喚する。
  //   空いている枠に離すと、生贄を全部選ぶ。ユニットの上に離すと、そのユニットが1体目の生贄になり、その枠に召喚される。生贄にできるのはエーススペック・アニマ以外のユニット
  async function summonSacrifice(card, zone, index) {
    if (!handCards.includes(card) || !canSummon()) return;
    const n = card.sacrifice;
    const fodder = () => ['attack', 'standby'].flatMap(z => field[z]).filter(e => e && !['ace', 'anima'].includes(getCardType(e.card)));
    if (fodder().length < n) { flashNote('生贄にできるユニットが足りません(' + n + '体必要です)'); return; }
    busy = true; updateDevButtons();
    draggedFrom.cardId = null; draggedFrom.card = null; screen.classList.remove('bf-dropping');
    const chosen = [];
    const first = field[zone][index];
    if (first) { if (!fodder().includes(first)) { flashNote('このユニットは生贄にできません'); busy = false; updateDevButtons(); return; } chosen.push(first); }
    while (chosen.length < n) {
      const e = await pickBlocker('やめる', { title: '「' + card.name + '」: 生贄にするユニットを選んでください(' + (chosen.length + 1) + '/' + n + ')', note: '生贄にしたユニットは墓地へ行きます。', list: fodder().filter(x => !chosen.includes(x)) });
      if (!e) { busy = false; updateDevButtons(); return; }
      chosen.push(e);
    }
    let dest = { zone, index };
    if (!first) {
      if (field[zone][index]) { busy = false; updateDevButtons(); return; }
    }
    if (!payCost(card)) { busy = false; updateDevButtons(); return; }
    handCards = handCards.filter(c => c !== card);
    renderHand();
    for (const e of chosen) { flashNote(e.card.name + ' を生贄にしました'); await destroyUnit('own', e, { sacrifice: true }); }
    // 生贄で枠が空いたので、そこに召喚する(離した場所が空いていなければ、空いている枠のうち手前を使う)
    if (field[dest.zone][dest.index]) { const f = ['attack', 'standby'].flatMap(z => field[z].map((v, i) => v ? null : { zone: z, index: i }).filter(Boolean))[0]; if (!f) { cardToHand('own', card); busy = false; updateDevButtons(); return; } dest = f; }
    field[dest.zone][dest.index] = { card, rested: false, sick: newSick(card) };
    renderField({ zone: dest.zone, index: dest.index });
    missionCount('summon');
    if (card.enter) { const run = runId; try { await onEnter('own', card, sleep); } catch (err) { console.error(err); } if (run !== runId) return; }
    busy = false; updateDevButtons();
  }
  function summon(zone, index) {
    const card = handCards.includes(draggedFrom.card) ? draggedFrom.card : null;
    if (!card || field[zone][index] || !canSummon() || isCastCard(card) || isWeapon(card) || isEvolver(card) || card.sacrifice) return;
    if (!tutOk('summon') || (TUT.zoneOnly && zone !== TUT.zoneOnly)) { flashNote(TUT.zoneOnly && tutOk('summon') ? 'アタックライン(手前の3枠)に置いてください' : 'いまは、案内のとおりに操作してください'); return; }
    if (!payCost(card)) return;
    handCards = handCards.filter(c => c !== card);
    field[zone][index] = { card, rested: false, sick: newSick(card) };   // 場のカードは、レスト/スタンドの状態を持つ。出たターンは召喚酔い(sick)
    draggedFrom.cardId = null; draggedFrom.card = null;
    screen.classList.remove('bf-dropping');
    renderHand();
    updateDevButtons();
    renderField({ zone, index });
    tutEvent('summon');
    missionCount('summon');
    if (card.enter) {                       // 登場時の効果が終わるまで、ほかの操作を止める
      const run = runId;
      busy = true; updateDevButtons();
      onEnter('own', card, sleep).catch(err => console.error(err)).then(() => { if (run === runId) { busy = false; updateDevButtons(); } });
    }
  }
  // ===== 登場時の効果 =====
  // card.enter に書かれた効果を、ユニットが場に出たときに発動する。side は 'own'(自分) か 'opp'(相手)。wait は演出の待ち時間。
  //   draw: 枚数 → 山札から引く。山札が空か、手札が上限のときは引けない
  async function onEnter(side, card, wait) {
    const e = card.enter;
    if (!e) return;
    const run = runId;
    if (e.summonRace) {
      // 山札の上から e.look 枚を見て、その中の対象(種族・ATK上限以下)を、任意で1枚選んで空いている枠に召喚する。残りは山札に戻してシャッフルする。
      // 空いている枠がなければ、効果は発動しない(山札も見ない)。対象がいても、召喚しないことを選べる
      const who = (side === 'own' ? '' : '相手の') + card.name + ' の効果: ';
      const f = fieldOf(side);
      const empties = ['attack', 'standby'].flatMap(z => f[z].map((v, i) => v ? null : { zone: z, index: i }).filter(Boolean));   // 盤面の枠(アタック3・待機5)の中の、空いている場所だけ
      if (!empties.length) { flashNote(who + '場に空きがないため、発動しません'); return; }
      const testPlay = side === 'own' && !gameActive;   // ゲーム開始前のテストプレイは山札がないので、カード一覧からランダムに見る(羅針盤と同じ)
      const dc0 = deckCount;
      const deck = testPlay ? shuffled(CARDS.filter(c => getCardType(c) === 'normal')).map(c => Object.assign({}, c)) : side === 'own' ? ownDeck : oppDeck;
      if (!deck.length) { flashNote(who + '山札がないため、発動しません'); return; }   // 見るのは、実際に山札に残っているカードだけ(10枚に満たなければ、残り全部)
      const looked = deck.slice(0, e.look || 10);
      const isTarget = (c) => getCardType(c) === 'normal' && (c.tags || []).includes('type_unit') && (c.tags || []).includes(e.summonRace) && cardAtk(c) <= e.maxAtk;
      let chosen = null, shown = null, pickedS = null;
      if (side === 'own') {   // 山札の上から見るカードを、画面の中央に表向きで並べて、その中から選ぶ
        deckCount = Math.max(0, (testPlay ? dc0 : deck.length) - looked.length); updateDeck && updateDeck();
        cueLook(looked.length);
        shown = await centerDraw(looked, deckTopRect(), isTarget);
        if (run !== runId) return;
        pickedS = await centerPick(shown, { title: card.name + ' の効果', note: '山札の上から ' + looked.length + ' 枚を見ています。召喚する' + (e.raceName || '騎士') + 'を選びます(召喚しないこともできます)。', isTarget, cancelLabel: '召喚しない' });
        if (run !== runId) return;
        chosen = pickedS ? pickedS.card : null;
      } else if (cpuGame) {   // CPU: 手札のエースの進化前ユニットがいれば、それを最優先。なければ、いちばんATKの高い対象
        const cands = looked.filter(isTarget);
        const pre = (c) => oppHandCards.some(a => a.evolveFrom === c.id) && !oppAceBase(c) ? 1 : 0;
        chosen = cands.sort((a, b) => pre(b) - pre(a) || cardAtk(b) - cardAtk(a))[0] || null;
        flashNote(who + '山札の上から ' + looked.length + ' 枚を見ています');
        shown = await centerDraw(looked, pileTopRect('oppDeckPile'), null, { faceDown: true });   // こちらからは裏向きのカードが飛んで、選んでいるのが見える
        pickedS = chosen ? shown.find(x => x.card === chosen) : null;
        await oppPickAnim(pickedS);
      } else chosen = looked.find(isTarget) || null;
      if (run !== runId) return;
      // 召喚する枠: 自分は、空いている枠から自分で選ぶ(空きが1つだけなら、そこに出る)。相手は自動で、手前の空きに出る
      // 自分のときは、選ばなかったカードを先に山札へ戻し、選んだカードは脇にどけておく(盤面の枠が見えるように)
      let slot = null;
      if (shown) {
        const others = shown.filter(x => x !== pickedS);
        const dRect = () => pileTopRect(side === 'own' ? 'bfDeckPile' : 'oppDeckPile');
        const back = Promise.all(others.map((x, i) => centerToRect(x, dRect(), 650, i * 40)));
        if (side === 'own' && pickedS && empties.length > 1) {
          const sr = document.getElementById('battleStage').getBoundingClientRect();
          await Promise.all([back, centerMove(pickedS, { x: sr.left + sr.width * 0.1 - pickedS.tx, y: sr.top + sr.height * 0.5 - pickedS.ty, sc: 1.4, rx: -180 }, 500)]);
        } else await back;
        if (run !== runId) return;
      }
      if (chosen) slot = side === 'own' && empties.length > 1 ? await pickEmptySlot(chosen.name + ' を召喚する、空いている枠を選んでください', empties) : empties[0];
      if (run !== runId) return;
      if (!slot) chosen = null;
      if (side === 'own' && pickedS && !chosen) await centerToDeck(pickedS);   // 枠を選ばなかったときは、山札へ戻す
      // ① 召喚するなら、先に場へ出す(選んだカードが、中央から枠へ飛んでいく)
      if (chosen) {
        f[slot.zone][slot.index] = { card: chosen, rested: !!e.rested, sick: newSick(chosen) };
        flashNote(who + chosen.name + ' を召喚');
        if (side === 'own') missionCount('summon');
        if (side === 'own') {
          renderField({ zone: slot.zone, index: slot.index });
          const el = document.getElementById(fieldBoxId('own', slot.zone)).children[slot.index];
          if (pickedS) { if (el) el.style.visibility = 'hidden'; await centerToSlot(pickedS, (el || document.getElementById('battleStage')).getBoundingClientRect(), !!e.rested); if (el) el.style.visibility = ''; }
        } else {
          renderOppField({ zone: slot.zone, index: slot.index });
          const el = document.getElementById(fieldBoxId('opp', slot.zone)).children[slot.index];
          if (pickedS) { if (el) el.style.visibility = 'hidden'; await centerToSlot(pickedS, (el || document.getElementById('battleStage')).getBoundingClientRect(), !!e.rested, true); if (el) el.style.visibility = ''; }
        }
        await wait(700);
        if (run !== runId) return;
      }
      // ② 見たカードのうち、召喚したカード以外を山札に戻して、シャッフルする(召喚のあと)
      {
        const rest = deck.splice(0, looked.length).filter(c => c !== chosen);
        deck.push(...rest);
        const mixed = shuffled(deck);
        deck.length = 0; deck.push(...mixed);
        if (side === 'own') { deckCount = testPlay ? dc0 : deck.length; updateDeck && updateDeck(); cueLookEnd(chosen ? 'field' : 'none', chosen ? 1 : 0); await shuffleOwn(); }
      }
      if (run !== runId) return;
      if (!chosen) { flashNote(who + (looked.some(isTarget) ? '召喚しませんでした' : '対象がいませんでした') + '(山札をシャッフル)'); return; }
      // ③ 召喚されたユニットの「登場時」効果(シャッフルのあと)
      await onEnter(side, chosen, wait);   // 召喚されたユニットの「登場時」効果も発動する
      return;
    }
    if (e.summonToken) await summonTokens(side, e.summonToken, wait);
    if (e.peekOppHand) await enterPeekHand(side, card);
    if (e.curse) await enterCurse(side, card);
    if (e.destroyAtkMax) await enterDestroyAtk(side, card, e.destroyAtkMax);
    if (e.heal) await enterHeal(side, card, e.heal);
    if (e.healFull) await enterHealFull(side, card, e.healFull);
    if (e.lover) await enterLover(side, card);
    if (e.search) await searchDeck(side, card, e.search);
    if (e.draw) await drawCards(side, card, e.draw, wait);
  }
  // トークンを場に召喚する(spec: { id: トークンのカードid, n: 体数 })。アタックラインの空きから順に出し、空きがなければ出せない
  async function summonTokens(side, spec, wait) {
    const tok = CARDS.find(c => c.id === spec.id);
    if (!tok) return;
    const f = fieldOf(side);
    for (let k = 0; k < (spec.n || 1); k++) {
      const empties = ['attack', 'standby'].flatMap(z => f[z].map((v, i) => v ? null : { zone: z, index: i }).filter(Boolean));
      if (!empties.length) { flashNote('場に空きがないため、' + tok.name + ' を召喚できません'); break; }
      // 自分のトークンは、空いている枠から召喚する場所を選べる(空きが1つなら、そこへ)
      const empty = side === 'own' && empties.length > 1
        ? await pickEmptySlot(tok.name + ' を召喚する、空いている枠を選んでください' + ((spec.n || 1) > 1 ? '(' + (k + 1) + '/' + spec.n + '体目)' : ''), empties)
        : empties[0];
      f[empty.zone][empty.index] = { card: Object.assign({}, tok), rested: false, sick: newSick(tok) };
      flashNote((side === 'own' ? '' : '相手の') + tok.name + ' を召喚');
      if (side === 'own') renderField({ zone: empty.zone, index: empty.index }); else renderOppField({ zone: empty.zone, index: empty.index });
      await wait(450);
    }
  }
  // 影の奪還: マナ1枚を墓地に送り、墓地から好きなカードを3枚まで手札に加える(墓地に送ったカードも選べる)
  async function manaToGraveThenGraveToHand(side, card, spec, wait, ctx) {
    const mana = side === 'own' ? manaCards : oppMana;
    let m = side === 'own' ? (ctx && ctx.mana) : null;
    if (side === 'own' && m && !mana.includes(m)) m = null;
    if (side === 'own' && !m && mana.length) {   // トリガーなどで、先に選んでいないとき
      const mc = await pickByCenter(mana.map(x => x.card), document.getElementById('bfMana'), '「' + card.name + '」: 墓地に送るマナゾーンのカードを選んでください', '選んだ1枚を墓地に送ります。');
      m = mc && mana.find(x => x.card === mc);
    }
    if (side !== 'own' && mana.length) m = mana.slice().sort((a, b) => cpuValue(a.card) - cpuValue(b.card))[0];   // CPU: いちばん価値の低いマナ
    if (!m) { flashNote(card.name + ' の効果: マナを墓地に送れませんでした'); return; }
    mana.splice(mana.indexOf(m), 1);
    cardToGrave(side, m.card);
    if (side === 'own') renderMana(); else renderOppMana();
    flashNote((side === 'own' ? '' : '相手の') + m.card.name + ' を、マナゾーンから墓地に送りました');
    await wait(600);
    for (let k = 0; k < spec.take; k++) {
      const hand = side === 'own' ? handCards : oppHandCards;
      const before = hand.length;
      await graveToMana(side, card, 'hand');
      if ((side === 'own' ? handCards : oppHandCards).length <= before) break;   // 選ばなかった・墓地が空・手札がいっぱいのときは、そこで終わる
    }
  }
  // 溺愛の執着者: 登場時、相手の手札をすべて見る(画面の中央に表向きで並べて、見終わったら「閉じる」)
  //   ルームマッチでは、相手のクライアントに手札を教えてもらう(handReq → handShow)
  async function enterPeekHand(side, card) {
    if (side !== 'own') { flashNote('相手の' + card.name + ' の効果: あなたの手札を見られました'); await sleep(700); return; }
    let list;
    if (pvp) {
      pvpSend({ t: 'handReq', name: card.name });
      const r = await Promise.race([pvpWait(x => x.t === 'handShow'), new Promise(res => setTimeout(() => res(null), 5000))]);
      if (!r) { flashNote(card.name + ' の効果: 相手の手札を見られませんでした'); return; }
      list = (r.ids || []).map(id => CARDS.find(c => c.id === id)).filter(Boolean).map(c => Object.assign({}, c));
    } else list = oppHandCards.slice();
    if (!list.length) { flashNote(card.name + ' の効果: 相手の手札はありません'); await sleep(600); return; }
    const run = runId;
    const handRect = document.getElementById('oppHand').getBoundingClientRect();
    const shown = await centerDraw(list, handRect);
    if (run !== runId) return;
    await centerPick(shown, { title: '「' + card.name + '」: 相手の手札(' + list.length + '枚)', note: '相手の手札をすべて見ました。', isTarget: () => false, cancelLabel: '閉じる' });
    if (run !== runId) return;
    await centerGatherTo(shown, handRect, true);
  }
  // 登場時、相手のATKが一定以下のユニットを1体選んで破壊する(enter.destroyAtkMax)
  async function enterDestroyAtk(side, card, maxAtk) {
    const foe = side === 'own' ? 'opp' : 'own';
    const list = ['attack', 'standby'].flatMap(z => fieldOf(foe)[z]).filter(e => e && entryAtk(e) <= maxAtk);
    if (!list.length) { flashNote(card.name + ' の効果: ATK' + maxAtk + '以下の相手ユニットがいません'); return; }
    let target;
    if (side === 'own') target = await pickBlocker('やめる', { title: '「' + card.name + '」: 破壊する相手のユニットを選んでください', note: 'ATK' + maxAtk + '以下のユニットを1体、破壊します。', list, side: 'opp' });
    else target = list.slice().sort((a, b) => cpuValue(b.card) - cpuValue(a.card))[0];
    if (!target) return;
    flashNote((side === 'own' ? '' : '相手の') + card.name + ' の効果: ' + target.card.name + ' を破壊');
    if (side === 'own' && pvp) { const z = oppField.attack.includes(target) ? 'attack' : 'standby'; pvpSend({ t: 'cmd', n: 'destroyUnit', zone: z, index: oppField[z].indexOf(target) }); }
    await sleep(400);
    await destroyUnit(foe, target);
  }
  // 呪縛: 登場時、①相手の場のユニット1体 か ②相手のマナゾーンの好きな2枚 を、次の相手のターン終了まで使用不可にする
  //   使用不可のユニットは、アタック・ブロック・移動ができない。使用不可のマナは、コストに使えない
  async function enterCurse(side, card) {
    const foe = side === 'own' ? 'opp' : 'own';
    const foeUnits = ['attack', 'standby'].flatMap(z => fieldOf(foe)[z]).filter(e => e && !e.cursed);
    const foeManaList = side === 'own' ? oppMana : manaCards;
    const canMana = foeManaList.filter(m => !m.cursed).length >= 1;
    if (!foeUnits.length && !canMana) { flashNote(card.name + ' の効果: 対象がいません'); return; }
    let mode;
    if (side === 'own') {
      const opts = [];
      if (foeUnits.length) opts.push(['相手のユニット1体を使用不可にする', 'unit']);
      if (canMana) opts.push(['相手のマナ2枚を使用不可にする', 'mana']);
      opts.push(['どちらもしない', null]);
      mode = await askChoice('呪縛の怨霊の効果', '次の相手のターン終了まで、使用不可にします(ユニットはアタック・ブロック・移動ができず、マナはコストに使えません)。', opts);
    } else mode = foeUnits.length ? 'unit' : 'mana';   // CPU: ユニットがいれば、いちばんATKの高いものを。いなければマナ
    if (!mode) return;
    if (mode === 'unit') {
      let target;
      if (side === 'own') target = await pickBlocker('やめる', { title: '「' + card.name + '」: 使用不可にする相手のユニットを選んでください', note: '光っているユニットをタップします。', list: foeUnits, side: 'opp' });
      else target = foeUnits.slice().sort((a, b) => entryAtk(b) - entryAtk(a))[0];
      if (!target) return;
      if (side === 'own') {
        if (pvp) { const z = oppField.attack.includes(target) ? 'attack' : 'standby'; pvpSend({ t: 'cmd', n: 'curseUnit', zone: z, index: oppField[z].indexOf(target) }); }
        target.cursed = true; renderOppField();
      } else { target.cursed = true; renderField(); }
      flashNote((side === 'own' ? '' : '相手の') + card.name + ' の効果: ' + target.card.name + ' は、次のターン終了まで使えません');
    } else {
      const picked = [];
      if (side === 'own') {
        for (let k = 0; k < 2; k++) {
          const avail = oppMana.filter(m => !m.cursed && !picked.includes(m));
          if (!avail.length) break;
          const c = await pickFromLooked('「' + card.name + '」: 使用不可にするマナを選んでください(' + (k + 1) + '/2)', '相手のマナゾーンから選びます。', avail.map(m => m.card), () => true, 'やめる');
          if (!c) break;
          picked.push(avail.find(m => m.card === c));
        }
        if (pvp && picked.length) pvpSend({ t: 'cmd', n: 'curseMana', idx: picked.map(m => oppMana.indexOf(m)) });
        picked.forEach(m => { m.cursed = true; });
        renderOppMana();
      } else {
        manaCards.filter(m => !m.cursed).sort((a, b) => (a.tapped ? 1 : 0) - (b.tapped ? 1 : 0)).slice(0, 2).forEach(m => { m.cursed = true; picked.push(m); });
        renderMana();
      }
      if (picked.length) flashNote((side === 'own' ? '' : '相手の') + card.name + ' の効果: マナ ' + picked.length + ' 枚が、次のターン終了まで使えません');
    }
    await sleep(500);
  }
  // 登場時の回復(enter.heal: 回復量)。自分は、回復するユニットを自分で選ぶ(ダメージを受けているユニットだけ選べる。最大HP以上は回復しない)。
  // 相手(CPU)は、いちばんダメージを受けているユニットを回復する
  async function enterHeal(side, card, amount) {
    if (side === 'own') { await healFlow(amount); return; }
    const list = ['attack', 'standby'].flatMap(z => oppField[z]).filter(e => e && (e.damage || 0) > 0);
    if (!list.length) return;
    const entry = list.sort((a, b) => b.damage - a.damage)[0];
    const heal = Math.min(amount, entry.damage);
    entry.damage -= heal;
    renderOppField();
    floatHeal(entry, heal, 'opp');
    flashNote('相手の' + entry.card.name + ' のHPが ' + heal + ' 回復しました');
    await sleep(600);
  }
  // 登場時の「愛人」(enter.lover): 味方ユニット1体を愛人にして、そのATKとHPを自分に加算する。愛人のATKは0になり(HPはそのまま)、
  //   愛人かこのカードのどちらかが場を離れると、もう一方も一緒に場を離れる(destroyUnit・手札に戻す効果の中で、みちづれにする)
  async function enterLover(side, card) {
    const f0 = fieldOf(side);
    const iris = ['attack', 'standby'].flatMap(z => f0[z]).find(e => e && e.card === card);
    if (!iris) return;
    const list = ['attack', 'standby'].flatMap(z => f0[z]).filter(e => e && e !== iris);
    const who = side === 'own' ? '' : '相手の';
    if (!list.length) { flashNote(who + card.name + ' の効果: 愛人にできる味方ユニットがいません'); return; }
    let lover;
    if (side === 'own') lover = await pickBlocker('やめる(愛人にしない)', { title: '「' + card.name + '」の効果', note: '愛人にする味方ユニットを1体選んでください。愛人のATKとHPが、このカードに加わります。', list });
    else lover = list.slice().sort((a, b) => (entryAtk(b) + entryHp(b)) - (entryAtk(a) + entryHp(a)))[0];
    if (!lover) return;
    const atk = entryAtk(lover), hp = entryHp(lover);
    iris.atkPerm = (iris.atkPerm || 0) + atk;
    iris.hpPerm = (iris.hpPerm || 0) + hp;
    lover.atkZero = true; lover.lover = true; lover.irisEntry = iris; iris.loverEntry = lover;
    if (side === 'own') renderField(); else renderOppField();
    floatHeal(iris, 0, side, 'ATK +' + atk + ' / HP +' + hp);
    flashNote(who + lover.card.name + ' が愛人になりました。' + card.name + ' のATK +' + atk + '、HP +' + hp);
    await sleep(900);
  }
  // エンゲージリングの絆: 片方が破壊されたら、もう片方も破壊される(リングも一緒に墓地へ)。破壊以外で場を離れたときは、離れた方は手札に戻り、もう片方は破壊される(bounceUnitEngaged)
  async function breakEngaged(side, entry) {
    const mate = entry.engaged;
    if (!mate) return;
    entry.engaged = null; mate.engaged = null;
    if (!locate(side, mate)) return;
    flashNote((side === 'own' ? '' : '相手の') + 'エンゲージリングの絆: ' + mate.card.name + ' も、一緒に破壊されます');
    await sleep(600);
    await destroyUnit(side, mate);
  }
  // 愛人と狂愛イリスは、どちらかが場を離れると、もう一方も一緒に場を離れる(破壊ではなく、場を離れるだけなので「破壊されたとき」の効果は働かない)
  async function leaveWithMate(side, entry) {
    const mate = entry.loverEntry || entry.irisEntry;
    if (!mate) return;
    entry.loverEntry = entry.irisEntry = null; mate.loverEntry = mate.irisEntry = null;
    if (!locate(side, mate)) return;
    flashNote((side === 'own' ? '' : '相手の') + '愛人の絆: ' + mate.card.name + ' も、一緒に場を離れます');
    await sleep(600);
    await destroyUnit(side, mate, { sacrifice: true });
  }
  // 登場時の全回復(enter.healFull: 人数)。ダメージを受けているユニットが人数以下なら、全員を全回復する。
  // それより多いときは、自分で人数ぶんを選ぶ(「ここまでにする」で、途中でやめられる)。相手(CPU)は、ダメージの大きいユニットから回復する
  async function enterHealFull(side, card, n) {
    const full = (entry, s) => {
      const heal = entry.damage || 0;
      entry.damage = 0;
      s === 'own' ? renderField() : renderOppField();
      floatHeal(entry, heal, s);
      flashNote((s === 'own' ? '' : '相手の') + entry.card.name + ' のHPが全回復しました');
    };
    const field0 = side === 'own' ? field : oppField;
    const list = ['attack', 'standby'].flatMap(z => field0[z]).filter(e => e && (e.damage || 0) > 0);
    if (!list.length) { if (side === 'own') flashNote('回復できるユニットがいません'); return; }
    let targets = list;
    if (list.length > n) {
      if (side !== 'own') targets = list.slice().sort((a, b) => b.damage - a.damage).slice(0, n);
      else {
        targets = [];
        let left = list.slice();
        for (let i = 0; i < n; i++) {
          const entry = await pickBlocker(i === 0 ? 'やめる(回復しない)' : 'ここまでにする', { title: '全回復するユニットを選んでください(あと ' + (n - i) + ' 体まで)', note: '選んだユニットのHPが、全回復します。', list: left });
          if (!entry) break;
          targets.push(entry);
          left = left.filter(x => x !== entry);
        }
      }
    }
    for (const entry of targets) { full(entry, side); await sleep(500); }
  }
  // 登場時のサーチ(enter.search: 対象のタグ。例 'type_spell')。山札からそのカードを1枚選んで手札に加え、山札をシャッフルする。
  // 対象がいなくても(手札がいっぱいでも)、山札のシャッフルだけは行う。山札で同じカードが複数あるときは、1種類につき1枚だけ並べる
  async function searchDeck(side, card, tag) {
    const run = runId;
    const label = tag === 'type_spell' ? 'スペル' : tag === 'type_weapon' ? 'ウェポン' : 'カード';
    const who = (side === 'own' ? '' : '相手の') + card.name + ' の効果: ';
    const isT = (c) => (c.tags || []).includes(tag);
    const distinct = (list) => list.filter(isT).filter((c, i, a) => a.findIndex(x => x.id === c.id) === i);
    if (side !== 'own') {   // CPU: いちばん価値の高い1枚を手札に加える(こちらからは、裏向きのカードが飛んで選ぶのが見える)
      const cands = distinct(oppDeck);
      if (!cands.length || oppHandCards.length >= MAX_HAND) {
        flashNote(who + (!cands.length ? '山札に' + label + 'がありませんでした' : '手札がいっぱいで、加えられません') + '(山札をシャッフル)');
        oppDeck = shuffled(oppDeck);
        return;
      }
      const best = cands.slice().sort((a, b) => cpuValue(b) - cpuValue(a))[0];
      flashNote(who + '山札から' + label + 'を探しています');
      const shown = await centerDraw(cands, pileTopRect('oppDeckPile'), null, { faceDown: true });
      const pickedS = shown.find(x => x.card === best);
      await oppPickAnim(pickedS);
      oppDeck.splice(oppDeck.indexOf(best), 1);
      oppHandCards.push(best); oppHandN = oppHandCards.length; renderOppHand(oppHandN);
      const el = oppHandNewEl(); if (el) el.style.visibility = 'hidden';
      const r = (el || document.getElementById('oppHand')).getBoundingClientRect();
      await Promise.all([
        centerMove(pickedS, { x: r.left + r.width / 2 - pickedS.tx, y: r.top + r.height / 2 - pickedS.ty, sc: Math.min(1, r.width / pickedS.w), rx: 0 }, 700, 'cubic-bezier(0.3, 0.2, 0.2, 1)').then(() => pickedS.fly.remove()),
        ...shown.filter(x => x !== pickedS).map(x => centerToRect(x, pileTopRect('oppDeckPile'), 700))
      ]);
      if (el) el.style.visibility = '';
      oppDeck = shuffled(oppDeck);
      flashNote(who + label + 'を1枚手札に加えました(山札をシャッフル)');
      return;
    }
    const testPlay = !gameActive;   // ゲーム開始前のテストプレイは山札がないので、カード一覧から探す
    const dc0 = deckCount;
    const pool = testPlay ? CARDS.filter(isT).map(c => Object.assign({}, c)) : ownDeck;
    const cands = distinct(pool);
    if (!cands.length || handCards.length >= MAX_HAND) {
      flashNote(who + (!cands.length ? '山札に' + label + 'がありませんでした' : '手札がいっぱいで、加えられません') + '(山札をシャッフル)');
      if (!testPlay) ownDeck = shuffled(ownDeck);
      await shuffleOwn();
      return;
    }
    // ① 山札にある対象のカードを、画面の中央に表向きで並べる
    deckCount = Math.max(0, dc0 - cands.length); updateDeck();
    cueLook(cands.length);
    const shown = await centerDraw(cands, deckTopRect());
    if (run !== runId) return;
    // ② 手札に加える1枚を選ぶ
    const picked = await centerPick(shown, { title: '「' + card.name + '」: 山札から' + label + 'を1枚選んでください', note: '選んだカードは手札に加わり、山札はシャッフルされます。', cancelLabel: false });
    if (run !== runId) return;
    // ③ 選んだ1枚は手札へ。残りは山札へ戻って、シャッフルする
    const rest = shown.filter(x => x !== picked);
    if (!testPlay) { const i = ownDeck.indexOf(picked.card); if (i >= 0) ownDeck.splice(i, 1); }
    cueLookEnd('hand', 1);
    await Promise.all([centerToHand(picked), centerGatherTo(rest, deckTopRect())]);
    if (run !== runId) return;
    if (testPlay) deckCount = Math.max(0, dc0 - 1);
    else { ownDeck = shuffled(ownDeck); deckCount = ownDeck.length; }
    updateDeck();
    await shuffleOwn();
  }
  // 山札から n 枚引く(登場時・スペル・トリガーの効果で共通)。山札が空か、手札が上限なら、引けるところまで
  async function drawCards(side, card, n, wait) {
    const run = runId;
    flashNote((side === 'own' ? '' : '相手の') + card.name + ' の効果: ' + n + '枚ドロー');
    for (let i = 0; i < n; i++) {
      if (run !== runId) return;
      if (side === 'own') {
        if (deckCount < 1 || handCards.length >= MAX_HAND) break;
        const pool = CARDS.filter(c => getCardType(c) === 'normal');
        const drawn = gameActive ? ownDeck.shift() : Object.assign({}, pool[Math.floor(Math.random() * pool.length)]);
        if (!drawn) break;
        await drawCardAnim(drawn, 520);
      } else {
        if (!oppDeck.length || oppHandCards.length >= MAX_HAND) break;
        oppHandCards.push(oppDeck.shift());
        oppHandN = oppHandCards.length;
        renderOppHand(oppHandN);
        await wait(600);
      }
    }
  }
  // 山札の上から2枚を見て、1枚を手札に加え、もう1枚を山札の一番下に置く(運命の羅針盤)。
  // 山札が1枚だけなら、その1枚を手札に加える。山札がないか、手札が上限なら発動しない。相手のCPUはサポートを発動しないので、いまは自分の側だけ
  async function compassEffect(side, card, e) {
    if (side !== 'own') {   // CPU: 見た中で、いちばん価値の高い1枚を手札に加える(こちらからは、裏向きのカードが飛んで選ぶのが見える)
      if (!oppDeck.length || oppHandCards.length >= MAX_HAND) return;
      const look = oppDeck.splice(0, e.look || 2);
      const chosen = look.slice().sort((a, b) => cpuValue(b) - cpuValue(a))[0];
      flashNote('相手の' + card.name + ' の効果: 山札の上から' + look.length + '枚を見ています');
      const shown = await centerDraw(look, pileTopRect('oppDeckPile'), null, { faceDown: true });
      const pickedS = shown.find(x => x.card === chosen);
      await oppPickAnim(pickedS);
      look.filter(c => c !== chosen).forEach(c => oppDeck.push(c));
      oppHandCards.push(chosen); oppHandN = oppHandCards.length; renderOppHand(oppHandN);
      const el = oppHandNewEl(); if (el) el.style.visibility = 'hidden';
      const r = (el || document.getElementById('oppHand')).getBoundingClientRect();
      await Promise.all([
        centerMove(pickedS, { x: r.left + r.width / 2 - pickedS.tx, y: r.top + r.height / 2 - pickedS.ty, sc: Math.min(1, r.width / pickedS.w), rx: 0 }, 700, 'cubic-bezier(0.3, 0.2, 0.2, 1)').then(() => pickedS.fly.remove()),
        ...shown.filter(x => x !== pickedS).map(x => centerToRect(x, pileTopRect('oppDeckPile'), 700))
      ]);
      if (el) el.style.visibility = '';
      flashNote('相手の' + card.name + ' の効果: 1枚を手札に加えました');
      return;
    }
    const run = runId;
    const testPlay = !gameActive;                     // ゲーム開始前のテストプレイは山札がないので、カード一覧からランダムに引く(ドローのテストプレイと同じ)
    if (testPlay ? deckCount < 1 : !ownDeck.length) { flashNote(card.name + ' の効果: 山札がないため、発動しません'); return; }
    if (handCards.length >= MAX_HAND) { flashNote(card.name + ' の効果: 手札がいっぱいで、加えられません'); return; }
    const look = testPlay
      ? shuffled(CARDS.filter(c => getCardType(c) === 'normal')).slice(0, Math.min(e.look || 2, deckCount)).map(c => Object.assign({}, c))
      : ownDeck.splice(0, e.look || 2);               // 上から取り出す(まだ山札の枚数には数えたまま)
    if (look.length < 2) {                            // 山札が1枚だけなら、その1枚を手札に加える
      flashNote(card.name + ' の効果: 山札が1枚だけなので、その1枚を手札に加えます');
      await drawCardAnim(look[0], 520);
      return;
    }
    // ① 山札から2枚を引いて、画面の中央に表向きで並べる
    const startRect = deckTopRect();
    deckCount -= look.length; updateDeck();
    cueLook(look.length);
    const shown = await centerDraw(look, startRect);
    if (run !== runId) return;
    // ② 手札に加える1枚を、タップして選ぶ
    const picked = await centerPick(shown, { title: '「' + card.name + '」: 山札の上から' + shown.length + '枚', note: '手札に加える1枚をタップしてください。残りの1枚は、山札の一番下に置かれます。', cancelLabel: false });
    if (run !== runId) return;
    // ③ 選んだ1枚は手札へ、もう1枚は山札の一番下へ(同時に動かす)
    const other = shown.find(s => s !== picked);
    cueLookEnd('hand', 1);
    await Promise.all([centerToHand(picked), centerToDeck(other)]);
    if (run !== runId) return;
    if (!testPlay) ownDeck.push(other.card);          // 山札の一番下へ
    deckCount += 1; updateDeck();
    if (e.shuffle) { if (!testPlay) ownDeck = shuffled(ownDeck); await shuffleOwn(); }   // 説明文どおり、いまは一番下のまま(シャッフルしない)
  }
  // 受付嬢の招集: 山札の上から e.look 枚を見て、種族 e.race のカードを e.max 枚まで手札に加えてよい。残りは山札に戻してシャッフルする
  //   対象がいなくても、見た10枚の画面は出す。(CPUは、この効果のカードをまだ使わない)
  async function lookAddEffect(side, card, e) {
    if (side !== 'own') return;
    const run = runId;
    const testPlay = !gameActive;   // ゲーム開始前のテストプレイは山札がないので、カード一覧からランダムに見る
    const dc0 = deckCount;
    if (testPlay ? dc0 < 1 : !ownDeck.length) { flashNote(card.name + ' の効果: 山札がないため、発動しません'); return; }
    const look = testPlay
      ? shuffled(CARDS.filter(c => getCardType(c) === 'normal')).slice(0, Math.min(e.look, dc0)).map(c => Object.assign({}, c))
      : ownDeck.splice(0, e.look);   // 山札の上から取り出す(見終わったら戻す)
    const isTarget = (c) => (c.tags || []).includes(e.race);
    deckCount = Math.max(0, dc0 - look.length); updateDeck();
    cueLook(look.length);
    let rest = await centerDraw(look, deckTopRect(), isTarget);
    if (run !== runId) return;
    let taken = 0;
    for (let n = 0; n < e.max; n++) {
      if (handCards.length >= MAX_HAND) { flashNote('手札がいっぱいで、これ以上加えられません'); break; }
      if (n > 0 && !rest.some(x => isTarget(x.card))) break;   // 1回目は、対象がいなくても画面を出して見せる
      const picked = await centerPick(rest, { title: '「' + card.name + '」: 山札の上から ' + look.length + ' 枚', note: '手札に加える「冒険者」を選びます(あと ' + (e.max - n) + ' 枚まで)。', isTarget, cancelLabel: n === 0 ? '加えない' : 'ここまでにする' });
      if (run !== runId) return;
      if (!picked) break;
      rest = rest.filter(x => x !== picked);
      taken++;
      await centerToHand(picked);
      if (run !== runId) return;
    }
    cueLookEnd('hand', taken);
    await centerGatherTo(rest, deckTopRect());   // 選ばなかったカードは、山札へ戻って、シャッフルする
    if (run !== runId) return;
    if (testPlay) deckCount = Math.max(0, dc0 - taken);
    else { rest.forEach(x => ownDeck.push(x.card)); ownDeck = shuffled(ownDeck); deckCount = ownDeck.length; }
    updateDeck();
    await shuffleOwn();
    flashNote(card.name + ' の効果: ' + (taken ? '冒険者を ' + taken + ' 枚手札に加えました' : '手札には加えませんでした') + '(山札をシャッフル)');
  }
  // ---- 対人(ルームマッチ): 山札を見ているときの様子と、山札のシャッフルを、相手の画面にも出す ----
  //   相手の画面には、裏向きのカードが並んで(何のカードかは見えない)、選ばれたカードが手札へ入ったり、残りが山札へ戻ったりする
  const cueLook = (n) => { if (pvp && gameActive && n > 0) pvpSend({ t: 'cue', k: 'look', n }); };            // 山札のカードを n 枚、中央に並べたとき
  const cueLookEnd = (to, n) => { if (pvp && gameActive) pvpSend({ t: 'cue', k: 'lookEnd', to, n: n || 0 }); };   // 見終わったとき(to: 'hand' 手札に加えた / 'field' 場に召喚した / 'none'、n: 選んだ枚数)
  async function shuffleOwn() { if (pvp && gameActive) pvpSend({ t: 'cue', k: 'shuffle' }); await shuffleAnim('bfDeckPile', 1); }   // 自分の山札のシャッフル(効果で行うもの)
  // ---- カードを画面の中央に並べる演出(運命の羅針盤・エステリア・魔力回収の護符で共通) ----
  // 動かしているカードは .bf-fly(裏面と表面を持つ3Dのカード)。中央では表向きで見える。
  // ※ .bf-fly には filter や opacity を付けない(付けると3Dが平らになって、いつも裏面が見えてしまう)
  const pileTopRect = (id) => { const pile = document.getElementById(id); return (pile.querySelector('.bf-face-top') || pile).getBoundingClientRect(); };
  const deckTopRect = () => pileTopRect('bfDeckPile');
  const graveTopRect = () => pileTopRect('bfGravePile');
  const flyT = (x, y, sc, rot, rx) => 'translate(' + x + 'px,' + y + 'px) perspective(900px) scale(' + sc + ') rotate(' + rot + 'deg) rotateX(' + rx + 'deg)';   // 遠近感は、移動したあとの場所で掛ける
  const CENTER_MAX_SCALE = 1.8;                       // 中央に並べるときの最大の大きさ(手札のカードの何倍か)
  const sleepMs = (ms) => new Promise(r => setTimeout(r, ms));
  // 山札などの上から、カードが1枚ずつ飛び出して、画面の中央に並び、表向きになる。枚数が多いときは小さくして複数の段に並べる。
  // isTarget があるとき、対象でないカードは暗くなって選べない。戻り値: [{ card, fly, w, h, tx, ty, sc, cur }]
  // 動かす1枚のカード(裏面と、手札と同じ見た目の表面)を作る。(tx, ty) は、置く場所の中心
  function makeCenterCard(card, w, h, tx, ty, sr) {
    const fly = document.createElement('div');
    fly.className = 'bf-fly bf-center-card';
    fly.style.width = w + 'px'; fly.style.height = h + 'px';
    fly.style.left = (tx - sr.left - w / 2) + 'px'; fly.style.top = (ty - sr.top - h / 2) + 'px';
    fly.innerHTML = '<div class="bf-fly-back"></div><div class="bf-fly-front"><span class="bf-cost"></span><span class="bf-hand-number"></span><span class="bf-hand-name"></span><span class="bf-stat"></span></div>';
    const front = fly.querySelector('.bf-fly-front');
    front.querySelector('.bf-cost').textContent = cardCost(card);
    front.querySelector('.bf-hand-number').textContent = card.number;
    front.querySelector('.bf-hand-name').textContent = card.name;
    if (!noStat(card) && card.atk != null && card.hp != null) setStat(front, cardAtk(card), cardAtk(card), cardHp(card), cardHp(card)); else front.querySelector('.bf-stat').remove();
    decorateCard(front, card);
    return { card, fly, w, h, tx, ty, sc: 1, cur: null, rot: 0 };
  }
  async function centerDraw(cards, startRect, isTarget, opt) {
    const faceDown = !!(opt && opt.faceDown);   // 相手が見るときは、こちらからは裏面のまま(めくらない)
    const rectList = Array.isArray(startRect) ? startRect : null;   // 1枚ずつ別の場所から出すときは、場所の配列を渡す(マナゾーンから直接など)
    const startFor = (i) => rectList ? rectList[i] : startRect;
    if (rectList) startRect = rectList[0];
    const stage = document.getElementById('battleStage');
    const sr = stage.getBoundingClientRect();
    const hand = document.getElementById('bfHand');
    const probe = document.createElement('div'); probe.className = 'bf-hand-card'; probe.style.visibility = 'hidden'; hand.appendChild(probe);
    const w = probe.offsetWidth, h = probe.offsetHeight; probe.remove();
    const n = cards.length;
    const maxSc = faceDown ? 1.25 : CENTER_MAX_SCALE;   // 相手が見ているときは、相手の手札のそばで、少し小さめに(相手の向きで)
    const areaW = sr.width * 0.82, areaH = faceDown ? (n <= 2 ? h * maxSc * 1.1 : sr.height * 0.32) : (n <= 2 ? h * CENTER_MAX_SCALE * 1.1 : sr.height * 0.58);
    const cx = sr.left + sr.width / 2, cy = sr.top + sr.height * (faceDown ? (n <= 2 ? 0.2 : 0.25) : (n <= 2 ? 0.45 : 0.58));
    let best = null;                                  // 段の数を変えながら、いちばん大きく並べられる並べ方を探す
    for (let r = 1; r <= 4; r++) {
      const cols = Math.ceil(n / r), rows = Math.ceil(n / cols);
      const sc = Math.min(maxSc, areaW / (cols * w * 1.3), areaH / (rows * h * 1.2));
      if (!best || sc > best.sc + 1e-6) best = { cols, rows, sc };
    }
    const sc = Math.max(best.sc, 0.9), cols = best.cols, rows = best.rows;   // 入りきらないときは、少し重ねる
    const stepX = cols > 1 ? Math.min(w * sc * 1.3, (areaW - w * sc) / (cols - 1)) : 0;
    const stepY = rows > 1 ? Math.min(h * sc * 1.2, (areaH - h * sc) / (rows - 1)) : 0;
    const ratio = Math.min(1, (startRect.height / startRect.width) / (h / w));
    const tilt = Math.acos(ratio) * 180 / Math.PI * (faceDown ? -1 : 1);
    const shown = cards.map((card, i) => {
      const row = Math.floor(i / cols), col = i % cols;
      const inRow = row < rows - 1 ? cols : n - cols * (rows - 1);
      const tx = cx + (col - (inRow - 1) / 2) * stepX, ty = cy + (row - (rows - 1) / 2) * stepY;
      const s = makeCenterCard(card, w, h, tx, ty, sr);
      if (isTarget && !isTarget(card)) s.fly.classList.add('dim');
      stage.appendChild(s.fly);
      s.sc = sc;
      if (faceDown) { s.rot = 180; s.fly.classList.add('opp-view'); }   // 相手の向き(上下逆)・相手のスリーブ
      return s;
    });
    const gapMs = Math.min(220, 1500 / n);
    const anims = shown.map((s, i) => {
      s.cur = flyT(0, 0, sc, s.rot, faceDown ? 0 : -180);
      return s.fly.animate([
        { transform: flyT(startFor(i).left + startFor(i).width / 2 - s.tx, startFor(i).top + startFor(i).height / 2 - s.ty, startFor(i).width / w, s.rot, tilt), offset: 0, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' },
        { transform: s.cur, offset: 1 }
      ], { duration: 800, delay: i * gapMs, fill: 'both' });   // 1枚ずつ、少しずらして出す
    });
    await Promise.all(anims.map(a => a.finished.catch(() => null)));
    return shown;
  }
  // 中央に並んだカードを、タップして1枚選ぶ。cancelLabel があれば、そのボタンで選ばずに終われる(null を返す)。false ならやめられない
  function centerPick(shown, opt) {
    return new Promise(resolve => {
      const o = overlayEl(); o.textContent = ''; o.classList.add('top'); o.classList.remove('hidden');
      const box = document.createElement('div');
      box.className = 'bf-ask bf-ask-slim';
      box.innerHTML = '<div class="bf-ask-title"></div><div class="bf-ask-note"></div><div class="bf-ask-buttons"></div>';
      box.querySelector('.bf-ask-title').textContent = opt.title;
      box.querySelector('.bf-ask-note').textContent = opt.note;
      const finish = (s) => { shown.forEach(x => { x.fly.style.pointerEvents = 'none'; x.fly.classList.remove('pickable'); }); hideOverlay(); resolve(s); };
      if (opt.cancelLabel !== false) {
        const none = document.createElement('button');
        none.type = 'button'; none.className = 'menu-btn back'; none.textContent = opt.cancelLabel || 'やめる';
        none.addEventListener('click', () => finish(null));
        box.querySelector('.bf-ask-buttons').appendChild(none);
      } else box.querySelector('.bf-ask-buttons').remove();
      o.appendChild(box);
      shown.forEach(s => {
        if (opt.isTarget && !opt.isTarget(s.card)) return;
        s.fly.style.pointerEvents = 'auto'; s.fly.classList.add('pickable');
        s.fly.addEventListener('click', () => finish(s), { once: true });
      });
    });
  }
  // カードを、いまの位置から別の場所・大きさ・向きへ動かす(x,y は中央に置いた位置からのずれ)
  async function centerMove(s, to, ms, easing, delay) {
    const end = flyT(to.x, to.y, to.sc, to.rot == null ? (s.rot || 0) : to.rot, to.rx);
    const a = s.fly.animate([{ transform: s.cur, offset: 0, easing: easing || 'cubic-bezier(0.4, 0, 0.2, 1)' }, { transform: end, offset: 1 }], { duration: ms, delay: delay || 0, fill: 'forwards' });
    s.cur = end;
    await a.finished.catch(() => null);
  }
  // 別の場所(山のてっぺん)へ、裏返りながら戻る。山と同じ角度に傾く
  function centerToRect(s, rect, ms, delay) {
    const ratio = Math.min(1, (rect.height / rect.width) / (s.h / s.w));
    const tilt = Math.acos(ratio) * 180 / Math.PI * (s.rot === 180 ? -1 : 1);
    return centerMove(s, { x: rect.left + rect.width / 2 - s.tx, y: rect.top + rect.height / 2 - s.ty, sc: rect.width / s.w, rx: tilt }, ms, 'cubic-bezier(0.5, 0, 0.7, 1)', delay).then(() => s.fly.remove());
  }
  const centerToDeck = (s) => centerToRect(s, deckTopRect(), 700);
  // 相手が見ているカードの中から1枚を選ぶ様子: 少し考えてから、選んだ1枚が持ち上がる
  async function oppPickAnim(s) {
    await sleepMs(700);
    if (!s) return;
    await centerMove(s, { x: 0, y: -14, sc: s.sc * 1.08, rx: 0 }, 350);
    await sleepMs(250);
  }
  // 相手の手札の、いちばん新しい1枚(空きの場所)を隠しておいて、その場所の枠を返す
  const oppHandNewEl = () => document.getElementById('oppHand').lastElementChild;
  // 選んだカードが、中央から手札の空きへ飛んでいく
  async function centerToHand(s) {
    handCards.push(s.card); renderHand(); updateDevButtons();
    const newEl = document.getElementById('bfHand').lastElementChild;
    newEl.style.visibility = 'hidden';
    const r = newEl.getBoundingClientRect();
    const rot = parseFloat(newEl.style.getPropertyValue('--offset')) * 3;
    await centerMove(s, { x: r.left + r.width / 2 - s.tx, y: r.top + r.height / 2 - s.ty, sc: 1, rot, rx: -180 }, 700, 'cubic-bezier(0.3, 0.2, 0.2, 1)');
    s.fly.remove(); newEl.style.visibility = '';
  }
  // 選んだカードが、中央から場やマナゾーンの枠(rect)へ、表向きのまま飛んでいく。着いたら消える(下の本物のカードが見える)
  async function centerToSlot(s, rect, rested, opp) {   // rested: レスト状態で出るカードは、横向きになりながら飛んでいく。opp: 相手の場は、はじめから相手の向き(180度)で、レストはそこから90度
    await centerMove(s, { x: rect.left + rect.width / 2 - s.tx, y: rect.top + rect.height / 2 - s.ty, sc: Math.min(1, (rested ? rect.height : rect.width) / s.w), rot: (opp ? 180 : 0) + (rested ? 90 : 0), rx: -180 }, 650, 'cubic-bezier(0.3, 0.2, 0.2, 1)');
    s.fly.remove();
  }
  // 残ったカードをぜんぶ中央に1つの山にまとめて(表向きのまま・光はひかえめ)、その山ごと目的の山(rect)へ戻す
  async function centerGatherTo(list, rect, faceDown) {
    if (!list.length) return;
    list.forEach(s => { s.fly.classList.remove('pickable'); s.fly.classList.add('calm'); });
    const stage = document.getElementById('battleStage'), sr = stage.getBoundingClientRect();
    const mx = sr.left + sr.width / 2, my = sr.top + sr.height * 0.5;
    await Promise.all(list.map((s, i) => centerMove(s, { x: mx - s.tx + (i % 5 - 2) * 1.2, y: my - s.ty - i * 0.8, sc: 1.1, rot: (s.rot || 0) + ((i * 37) % 9 - 4) * 0.8, rx: faceDown ? 0 : -180 }, 600, 'cubic-bezier(0.4, 0, 0.2, 1)', Math.min(i * 25, 500))));
    await sleepMs(250);
    await Promise.all(list.map((s, i) => {
      const ratio = Math.min(1, (rect.height / rect.width) / (s.h / s.w));
      const tilt = Math.acos(ratio) * 180 / Math.PI * (s.rot === 180 ? -1 : 1);
      return centerMove(s, { x: rect.left + rect.width / 2 - s.tx, y: rect.top + rect.height / 2 - s.ty, sc: rect.width / s.w, rot: s.rot || 0, rx: (faceDown ? 0 : -180) + tilt }, 700, 'cubic-bezier(0.5, 0, 0.7, 1)');
    }));
    list.forEach(s => s.fly.remove());
  }
  // 手札をすべて山札に戻して、シャッフルして、n枚引く(運命の再編)
  async function reshuffleDraw(side, card, n, wait) {
    const run = runId;
    flashNote((side === 'own' ? '' : '相手の') + card.name + ' の効果: 手札をすべて山札に戻します');
    if (side === 'own') {
      if (handCards.length) {
        await returnHandAnim(1500);                      // 手札を1つの山にまとめて、山ごと山札へ重ねる
        if (run !== runId) return;
        if (gameActive) ownDeck = ownDeck.concat(handCards);
        deckCount += handCards.length;
        handCards = [];
        renderHand(); updateDeck(); updateDevButtons();
        await wait(250);
        if (run !== runId) return;
      }
      await shuffleOwn();
      if (run !== runId) return;
      if (gameActive) ownDeck = shuffled(ownDeck);
    } else {
      oppDeck = shuffled(oppDeck.concat(oppHandCards));
      oppHandCards = []; oppHandN = 0; renderOppHand(0);
      await wait(600);
      if (run !== runId) return;
    }
    await drawCards(side, card, n, wait);
  }
  // スペル・サポートの効果(card.onCast)。手札から発動したときと、トリガーで無償発動したときに動く
  // ===== 使える条件と、ATK上昇の対象 =====
  // card.castRequires: { ace: true } → エーススペックが自分の場にいるときだけ使える
  // card.onCast.atkBuff: { amount, race, exceptType } → 自分の場の、その種族で、その種類でない(例: エース以外の)ユニット1体のATKを、次の自分のターンまで上げる
  const buffTargets = (buff) => ['attack', 'standby'].flatMap(z => field[z]).filter(e => e && hasKw(e.card, buff.race) && !(e.card.tags || []).includes(buff.exceptType));
  function castBlockedReason(card) {
    if (card.onCast && card.onCast.negateAttack) return 'チェーン専用です。チェーンゾーンにセットして使います';
    const rq = card.castRequires || {};
    if (rq.ace && !['attack', 'standby'].some(z => field[z].some(e => e && getCardType(e.card) === 'ace'))) return 'エーススペックが場にいないため、使えません';
    const buff = card.onCast && card.onCast.atkBuff;
    if (buff && !buffTargets(buff).length) return '対象になるユニットがいないため、使えません';
    const c = card.onCast || {};
    const units = ['attack', 'standby'].flatMap(z => field[z]).filter(Boolean);
    const others = handCards.filter(x => x !== card);
    if ((c.turnAtk || c.bounce || c.shift || c.sacDraw) && !units.length) return '自分の場にユニットがいないため、使えません';
    if ((c.trashDraw || c.manaSwap || c.lifeSwap) && !others.length) return '手札にほかのカードがないため、使えません';
    if ((c.manaSwap || c.manaToGraveThenGraveToHand) && !manaCards.length) return 'マナゾーンにカードがないため、使えません';
    if (c.lifeSwap && !ownLife.length) return 'ライフがないため、使えません';
    if (c.inheritAbilities && units.length < 2) return '自分の場にユニットが2体以上いないため、使えません';
    if (c.lockOpp && !['attack', 'standby'].some(z => oppField[z].some(Boolean))) return '相手の場にユニットがいないため、使えません';
    if (card.heal && !units.some(e => (e.damage || 0) > 0)) return '回復できるユニットがいないため、使えません';
    return null;
  }
  async function atkBuffEffect(card, buff, target, side) {
    side = side || 'own';
    if (!target) return;
    if (!['attack', 'standby'].some(z => fieldOf(side)[z].includes(target))) { flashNote(card.name + ' の効果: 対象のユニットがいなくなりました'); return; }
    target.atkBoost = (target.atkBoost || 0) + buff.amount;
    flashNote((side === 'own' ? '' : '相手の') + target.card.name + ' のATKが +' + buff.amount + ' されました(次のターンまで)');
    if (side === 'own') renderField(); else renderOppField();
    await sleep(600);
  }
  async function castEffect(side, card, wait, ctx) {
    const c = card.onCast;
    if (!c) return;
    if (c.atkBuff) await atkBuffEffect(card, c.atkBuff, ctx && ctx.target, side);
    if (c.draw) await drawCards(side, card, c.draw, wait);
    if (c.graveToMana) await graveToMana(side, card);
    if (c.manaToGraveThenGraveToHand) await manaToGraveThenGraveToHand(side, card, c.manaToGraveThenGraveToHand, wait, ctx);
    if (c.summonToken) await summonTokens(side, c.summonToken, wait);   // 影の呼び鈴など: トークンを場に召喚する
    if (c.reshuffleDraw) await reshuffleDraw(side, card, c.reshuffleDraw, wait);
    if (c.compass) await compassEffect(side, card, c.compass);
    if (c.lookAdd) await lookAddEffect(side, card, c.lookAdd);
    if (side === 'own') await newSupportEffects(card, c, wait, ctx || {});
    else await oppSupportEffects(card, c, wait, ctx || {});
  }
  // CPUが使うサポート・スペルの効果(サーチ・手札の入れ替えドロー・生贄ドロー・マナ加速・ATK上昇)
  function cpuSearchTarget(e) {
    const cands = oppDeck.filter(c => (c.tags || []).includes(e.type) && cardCost(c) <= e.maxCost);
    if (!cands.length) return null;
    const val = (c) => cpuValue(c) + (oppHandCards.some(a => a.evolveFrom === c.id) ? 4000 : 0) + (c.enter ? 300 : 0);
    return cands.slice().sort((a, b) => val(b) - val(a))[0];
  }
  async function oppSupportEffects(card, c, wait, ctx) {
    const alive = (u) => u && ['attack', 'standby'].some(z => oppField[z].includes(u));
    if (c.turnAtk && alive(ctx.unit)) {
      ctx.unit.atkTurnBoost = (ctx.unit.atkTurnBoost || 0) + c.turnAtk.amount;
      renderOppField();
      flashNote('相手の' + ctx.unit.card.name + ' のATKが +' + c.turnAtk.amount + ' されました');
      await wait(600);
    }
    if (c.sacDraw && alive(ctx.unit)) {
      await destroyUnit('opp', ctx.unit);
      await drawCards('opp', card, c.sacDraw.draw, wait);
    }
    if (c.trashDraw) {
      const h = ctx.handCard;
      if (h && oppHandCards.includes(h)) {
        oppRemoveHand(h); cardToGrave('opp', h);
        flashNote('相手が ' + h.name + ' を墓地に置きました');
        await wait(500);
      }
      await drawCards('opp', card, c.trashDraw.draw, wait);
    }
    if (c.search) {
      const t = cpuSearchTarget(c.search);
      if (t && oppHandCards.length < MAX_HAND) {
        oppDeck.splice(oppDeck.indexOf(t), 1);
        oppDeck = shuffled(oppDeck);
        oppHandCards.push(t); oppHandN = oppHandCards.length; renderOppHand(oppHandN);
        flashNote('相手が「' + t.name + '」を公開して、手札に加えました');
        await castVisual(t, '相手が公開');
        await wait(900);
      } else flashNote('相手の ' + card.name + ' の効果: 山札に対象がありませんでした');
    }
    if (c.quickCharge && oppMana.length < MANA_MAX) {
      oppMana.push({ card, tapped: false, locked: false, quick: true });
      renderOppMana();
      flashNote('相手の ' + card.name + ' が、マナゾーンに置かれました');
      await wait(500);
    }
  }

  function renderField(justSummoned) {
    pvpTouch();
    [['attack', 'bfAttack'], ['standby', 'bfStandby']].forEach(([zone, boxId]) => {
      const box = document.getElementById(boxId);
      box.textContent = '';
      field[zone].forEach((entry, index) => {
        if (entry) {
          const el = makeFieldCard(entry.card, entry);
          el.classList.toggle('rested', entry.rested);
          el.dataset.zone = zone; el.dataset.index = index;
          el.addEventListener('click', (event) => { if (!gameActive && testDestroy) { event.stopImmediatePropagation(); destroyUnit('own', entry); } }, true);   // (テスト用)破壊モード
          // (テスト用)場のカードを右クリックすると、レスト/スタンドを切り替えられる。アタックを作るまでの仮の操作
          setupAttackDrag(el, entry);   // アタックできるのは、前のアタックラインのユニットだけ(後ろのスタンバイラインは攻撃できない)。ライン移動・オリジン化のドラッグも、ここで受ける
          el.addEventListener('contextmenu', (event) => {
            event.preventDefault();
            entry.rested = !entry.rested;
            el.classList.toggle('rested', entry.rested);
          });
          // 召喚した直後のカードは、枠の少し上に浮かんでから、場にふわっと降りる演出をつける
          if (justSummoned && justSummoned.zone === zone && justSummoned.index === index) {
            el.classList.add(justSummoned.ace ? 'summoning-ace' : 'summoning');
            if (justSummoned.noEntrance) el.dataset.noEntrance = '1';   // 装備などで描き直しただけのときは、登場演出(紋章・剣など)を重ねない
            el.addEventListener('animationend', () => el.classList.remove('summoning', 'summoning-ace'), { once: true });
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
  function renderPile(container, count, topCard) {
    if (container && container.id === 'bfGravePile') pvpTouch();
    container.textContent = '';
    if (/GravePile$/.test(container.id)) {   // 墓地: スペルゾーンやアニマゾーンと同じ、平らに置いたカード(いちばん上だけが表向きで見える)
      container.style.height = PILE_H + 'cqw';
      container.style.setProperty('--w', PILE_W + 'cqw');
      container.style.setProperty('--h', PILE_H + 'cqw');
      const flat = document.createElement('div');
      if (count <= 0) { flat.className = 'bf-pile-empty'; container.appendChild(flat); return; }
      flat.className = 'bf-face-top bf-flat' + (topCard ? ' faceup' : '');
      if (topCard) paintCard(flat, topCard);
      if (topCard) {
        if (topCard.image) flat.style.background = 'url("' + topCard.image + '") center/100% 100% no-repeat';
        else { flat.innerHTML = '<b></b><span></span>'; flat.querySelector('b').textContent = topCard.number; flat.querySelector('span').textContent = topCard.name; }
      }
      container.appendChild(flat);
      return;
    }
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
    // 山は、カード1枚ごとを重ねて表す(シャッフルの演出で動くカードと同じ見た目)
    for (let i = 0; i < count; i++) {
      const layer = document.createElement('div');
      layer.className = 'bf-face bf-face-top';
      layer.style.transform = 'translateZ(' + ((i - (count - 1) / 2) * PILE_STEP) + 'cqw)';
      if (topCard && i === count - 1) {   // 墓地は、いちばん上のカードが表向きで見える
        layer.classList.add('faceup');
        paintCard(layer, topCard);
        if (topCard.image) layer.style.background = 'url("' + topCard.image + '") center/100% 100% no-repeat';   // 絵があるカードは、絵を出す
        else {
          layer.innerHTML = '<b></b><span></span>';
          layer.querySelector('b').textContent = topCard.number;
          layer.querySelector('span').textContent = topCard.name;
        }
      }
      box.appendChild(layer);
    }
    container.appendChild(box);
  }

  // ライフ: 裏向きのカードを少しずつずらして並べる
  function renderLife(count, boxId, countId) {
    if (boxId === 'bfLife') pvpTouch();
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
  let matchOver = false;   // 勝敗がついたあとは true(メニューを開かせない)
  let gameActive = false; // 「ゲーム開始の流れ」を動かしている間は true(墓地などの仮データを出さない)
  const MANA_PER_ROW = 8;   // 横に8枚で次の列へ
  const MANA_MAX = 16;      // マナゾーンの上限(2列ぶん)
  // マナゾーンを描く。toggle=true: クリックで使用済み/未使用を切り替え(自分側のテスト用)、false: クリックで拡大
  function renderManaZone(zone, list, toggle, onCharge, onTap) {
    zone.textContent = '';
    const row = document.createElement('div');
    row.className = 'bf-mana-row';
    list.forEach((mana, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'bf-mana-card' + (mana.tapped ? ' tapped' : '') + (mana.locked ? ' locked' : '') + (mana.cursed ? ' cursed' : '');
      // 横が詰まったら、2列目(手前側)に並べる
      el.style.left = (1.2 + (i % MANA_PER_ROW) * 2.1) + 'cqw';
      el.style.top = (0.3 + Math.floor(i / MANA_PER_ROW) * 5.6) + 'cqw';
      el.textContent = mana.card.number;
      paintCard(el, mana.card);
      el.title = mana.card.name + (mana.locked ? '(コストに使用済み)' : mana.tapped ? '(レスト)' : '(スタンド)');
      el.addEventListener('click', onTap ? () => onTap(mana) : toggle
        ? () => { mana.tapped = !mana.tapped; renderMana(); }
        : () => openCardZoom(mana.card, { reveal: true, noFlip: true }));
      // 自分のマナは、スタンドフェイズにアニマの上へドラッグして離すと、エーテルとして溜められる
      if (onCharge) {
        const panel = document.getElementById('bfAnimaPanel');
        setupPointerDrag(el, {
          ghostParent: document.getElementById('battleStage'),
          targetAt: (under) => canEther() ? under.closest('#bfAnimaPanel') : null,
          onStart: () => { if (canEther()) panel.classList.add('ether-ready'); },
          onEnd: () => panel.classList.remove('ether-ready'),
          onHover: (next, prev) => {
            if (prev) prev.classList.remove('drop-target');
            if (next) next.classList.add('drop-target');
          },
          onDrop: () => chargeEther(mana)
        });
      }
      row.appendChild(el);
    });
    zone.appendChild(row);
  }
  function renderMana() {
    pvpTouch();
    renderManaZone(document.getElementById('bfMana'), manaCards, !gameActive, true, gameActive ? tapMana : null);
  }

  // 墓地一覧
  const graveCards = () => gameActive ? ownGrave.slice() : CARDS.slice().sort((a, b) => a.number - b.number).slice(0, GRAVE_COUNT);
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
      if (card.image) { face.style.background = 'url("' + card.image + '") center/100% 100% no-repeat'; face.classList.add('has-image'); }   // 絵があるカードは、絵を出す
      else { face.textContent = card.number; paintCard(face, card); }
      const name = document.createElement('div');
      name.className = 'zukan-name';
      name.textContent = card.name;
      item.append(face, name);
      item.addEventListener('click', () => openCardZoom(card, { reveal: true, image: true }));
      list.appendChild(item);
    });
    document.getElementById('graveModal').classList.remove('hidden');
  }
  function closeGrave() {
    document.getElementById('graveModal').classList.add('hidden');
  }

  // アニマゾーン: アニマのカードを1枚置く。faceDown=true の間は、ゲーム開始まで裏向きで置いておく
  let pvp = null;       // 対人バトルのとき { net, host, oppName, myIds, oppIds, inbox, waiters, ... }
  let cpuGame = null;   // CPU戦のとき { level, myIds, oppIds, reward }
  let myAnimaCard = null, oppAnimaCard = null;   // CPU戦では、それぞれのデッキのアニマ
  const animaOf = (n) => { const c = n === 0 ? myAnimaCard : oppAnimaCard; if (c) return c; const l = CARDS.filter(c => getCardType(c) === 'anima'); return l[Math.min(n, l.length - 1)]; };
  function fillAnimaSlot(zone, card, faceDown) {
    zone.textContent = '';
    paintCard(zone, null);
    zone.onclick = null;
    zone.classList.toggle('filled', !!card);
    zone.classList.toggle('facedown', !!card && faceDown);
    if (!card) {
      zone.innerHTML = '<span class="bf-compass"></span>';
      return;
    }
    if (faceDown) { zone.title = 'アニマ(裏向き)'; return; }
    const number = document.createElement('span');
    number.className = 'bf-anima-number';
    number.textContent = card.number;
    const name = document.createElement('span');
    name.className = 'bf-anima-name';
    name.textContent = card.name;
    zone.append(number, name);
    paintCard(zone, card);
    zone.title = card.name;
    zone.onclick = () => openCardZoom(card, { reveal: true, noFlip: true }); // アニマは解放まで裏を見せない
  }
  function renderAnima(faceDown) {
    pvpTouch();
    fillAnimaSlot(document.getElementById('bfAnima'), animaOf(0), !!faceDown);
  }

  // ===== 相手側(テスト用の見た目) =====
  // 見えるのは、ライフ・マナ・手札の「枚数の見た目」と、場に出ているカード。
  // 山札と墓地の枚数は見えないように、山の厚みは枚数に関係なく同じにする。
  const OPP_LIFE = 8;
  const OPP_HAND = 6;
  const OPP_PILE_LOOK = 20;

  function makeFieldCard(card, entry) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'bf-slot filled';
    el.innerHTML = '<span class="bf-cost"></span><span class="bf-hit"></span><span class="bf-stat"></span><span class="bf-anima-number"></span><span class="bf-anima-name"></span>';
    el.querySelector('.bf-cost').textContent = cardCost(card);
    const atkNow = entry ? entryAtk(entry) : cardAtk(card), hitNow = entry ? entryHit(entry) : cardHit(card);
    setStat(el, atkNow, cardAtk(card), entry ? entryHp(entry) : cardHp(card), cardHp(card));
    if (entry && entry.cursed) el.classList.add('cursed');
    if (entry && (entry.lover || entry.loverEntry || entry.hasLover)) { const b = document.createElement('span'); b.className = 'bf-lover-badge'; b.textContent = entry.lover ? '愛人' : '狂愛'; el.appendChild(b); }   // 狂愛イリスと愛人の目印
    if (entry && entry.taunting) { el.classList.add('taunting'); const k = document.createElement('span'); k.className = 'bf-kw'; k.textContent = '挑発'; el.appendChild(k); }
    if (entry && entry.sick) { el.classList.add('sick'); const z = document.createElement('span'); z.className = 'bf-sick'; z.textContent = 'Zzz'; el.appendChild(z); }   // 召喚酔い
    el.querySelector('.bf-hit').textContent = '⚔' + hitNow;
    el.querySelector('.bf-hit').title = 'ヒット ' + hitNow;
    // ウェポンは、カードの下に入って、すこしずらして重なっているのがわかるようにする
    const weapons = (entry && entry.weapons) || [];
    const stack = ((entry && entry.under) || []).concat(weapons);   // エースの進化前ユニットも、ウェポンと同じようにカードの下に重なる
    if (stack.length) {
      el.classList.add('has-weapon');
      el.style.setProperty('--wp-shadow', stack.map((w, i) => (0.55 * (i + 1)) + 'cqw ' + (0.75 * (i + 1)) + 'cqw 0 0 #3b4f8f, ' + (0.55 * (i + 1)) + 'cqw ' + (0.75 * (i + 1)) + 'cqw 0 0.12cqw #f4d99a').join(', '));
      if (atkNow !== cardAtk(card)) el.classList.add('atk-up');
    }
    el.querySelector('.bf-anima-number').textContent = card.number;
    el.querySelector('.bf-anima-name').textContent = card.name;
    decorateCard(el, card);
    // 装備しているカード(ウェポン・オリジン)を、すごく小さいカードにして、右端に縦に並べて表示する
    const equips = entry ? weapons.concat(originsOf(entry)) : [];
    equips.forEach((w, i) => {
      const mini = document.createElement('span');
      mini.className = 'bf-eq' + (w.isOrigin ? ' origin' : '');
      mini.style.top = (0.4 + i * 1.55) + 'cqw';
      mini.title = w.name;
      el.appendChild(mini);
    });
    // クリックで拡大表示。装備しているカードがあれば、「本体」と装備カードを切り替えて、それぞれの詳細も見られる
    const tabs = equips.length ? [{ label: '本体', card }].concat(equips.map(w => ({ label: w.isOrigin ? 'オリジン: ' + w.name : w.name, card: w }))) : null;
    el.addEventListener('click', () => openCardZoom(card, { reveal: true, noFlip: true, tabs, active: 0 }));
    return el;
  }

  function renderOpponent() {
    const sorted = CARDS.slice().sort((a, b) => a.number - b.number);
    const normals = sorted.filter(c => getCardType(c) === 'normal');
    const animas = sorted.filter(c => getCardType(c) === 'anima');

    oppLifeN = OPP_LIFE;
    renderLife(OPP_LIFE, 'oppLife', null);
    renderManaZone(document.getElementById('oppMana'),
      sorted.slice(3, 8).map((card, i) => ({ card, tapped: i < 3 })), false);
    renderPile(document.getElementById('oppDeckPile'), OPP_PILE_LOOK);
    renderPile(document.getElementById('oppGravePile'), OPP_PILE_LOOK);

    // テストプレイの相手の場: 飾りではなく、本物のユニットとして置く(アタックの対象になり、ダメージ・破壊・挑発や守護も働く)
    const mk = (card) => ({ card: Object.assign({}, card), rested: false, sick: false, damage: 0, weapons: [], under: [] });
    oppField.attack = new Array(ATTACK_SLOTS).fill(null);
    oppField.standby = new Array(STANDBY_SLOTS).fill(null);
    normals.slice(0, 2).forEach((c, i) => { oppField.attack[i] = mk(c); });
    normals.slice(2, 5).forEach((c, i) => { oppField.standby[i] = mk(c); });
    renderOppField();

    const anima = document.getElementById('oppAnima');
    anima.textContent = '';
    const oppAnima = animas[animas.length > 1 ? 1 : 0];
    if (oppAnima) {
      const filled = makeFieldCard(oppAnima);
      anima.replaceWith(filled);
      filled.id = 'oppAnima';
    }

    renderOppHand(OPP_HAND);
  }
  function renderOppHand(count) {
    const hand = document.getElementById('oppHand');
    hand.textContent = '';
    const mid = (count - 1) / 2;
    for (let i = 0; i < count; i++) {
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
    pvpTouch();
    renderPile(document.getElementById('bfDeckPile'), deckCount);
    document.getElementById('bfDeck').textContent = '残り' + deckCount + '枚';
  }
  // ターンの状態(ゲーム開始の流れの中でだけ使う)。ドローは、スタンドフェイズに1回だけ、山札に触れて行う
  const turn = { started: false, my: false, phase: null, oppPhase: null, drew: false, noDraw: false, placed: false, moved: false, supportUsed: false };
  let ether = 0;
  let oppEther = 0;
  let oppAnimaHome = true;   // CPU戦: 相手のアニマがアニマゾーンにいるか
  let oppLifeN = 0;
  let oppDeck = [], oppHandCards = [], oppMana = [];   // 相手の山札・手札・マナ(実際のカード)
  const oppField = { attack: [], standby: [] };           // 相手の場(自分の場と同じ形)
  let ownLife = [], oppLife = [], ownGrave = [], oppGrave = [];   // ライフ・墓地にある実際のカード
  let etherCards = [];
  let animaHome = true;   // 自分のアニマが、アニマゾーンにいるか(場に出ているあいだは false)
  const ETHER_MAX = 5;
  const ETHER_COLORS = ['#27e0ff', '#3db4ff', '#6c8dff', '#a57cff', '#e07bff'];   // ゲージの色(下=水色 → 上=ピンク)
  const needDraw = () => gameActive && turn.my && turn.phase === 'stand' && !turn.drew && !turn.noDraw;
  const canDraw = () => !busy && deckCount >= 1 && handCards.length < MAX_HAND && (!gameActive || needDraw()) && tutOk('draw');
  // 召喚はメインフェイズに行う(ゲーム開始の流れの外のテストバトルでは、いつでもできる)
  const canSummon = () => (!gameActive || (turn.my && turn.phase === 'main')) && (tutOk('summon') || tutOk('chain') || tutOk('cast'));
  // ※ ゲーム開始の流れの外(テストプレイ)では、ターンの決まりなしに、好きなだけ操作できる
  const canTapMana = () => gameActive && turn.my && turn.phase === 'main' && tutOk('tap');
  const canAttack = (entry) => !attacking && field.attack.includes(entry) && (!gameActive || (turn.my && turn.phase === 'attack' && !entry.rested && !entry.sick && !entry.cursed && tutOk('attack')));   // テストプレイ(ゲーム外)では、いつでも何度でもアタックできる
  const canMove = () => !drawPending() && gameActive && turn.my && turn.phase === 'stand' && !turn.moved && !attacking && !moving && tutOk('move');
  let moving = false;
  const drawPending = () => needDraw() && deckCount >= 1 && handCards.length < MAX_HAND;   // スタンドフェイズは、まずドローしてから(ドローするまで、マナ・エーテル・ライン移動・次のフェイズに進めない)
  const manaOk = (card) => !card || getCardType(card) !== 'ace';   // エーススペックは、マナに置けない
  const canPlaceMana = (card) => manaOk(card) && !drawPending() && handCards.length > 0 && manaCards.length < MANA_MAX && (!gameActive || (turn.my && turn.phase === 'stand' && !turn.placed)) && tutOk('mana');
  const canEther = () => !drawPending() && animaHome && ether < ETHER_MAX && (!gameActive || (turn.my && turn.phase === 'stand')) && tutOk('ether');
  const PHASES = [['stand', 'スタンドフェイズ'], ['main', 'メインフェイズ'], ['attack', 'アタックフェイズ'], ['end', 'エンドフェイズ']];
  function updateDevButtons() {
    document.getElementById('devShuffle').disabled = busy || deckCount < 2 || gameActive;
    document.getElementById('bfDeckZone').classList.toggle('can-draw', canDraw());
    document.getElementById('bfDeckZone').classList.toggle('draw-hint', canDraw() && needDraw());
    document.getElementById('bfAnimaPanel').classList.toggle('anima-ready', canSummonAnima());
    updatePhaseUI();
    document.getElementById('devStart').disabled = busy;
    ['devEtherUp', 'devEtherReset', 'devDestroy'].forEach(id => { document.getElementById(id).classList.toggle('hidden', gameActive); });
  }

  // シャッフル(ヒンドゥーシャッフル・縦): 山札の下から少しずつ(数枚〜十枚ほど)のかたまりを、横ではなく
  // 手前(画面の下)へ引き抜き、持ち上げて、残りの山の一番上へ重ねる。これを何度もくり返す
  async function shuffleAnim(pileId, dir) {
    const box = document.querySelector('#' + pileId + ' .bf-box');
    if (!box) return;
    const cards = Array.from(box.children);   // 下のカードから順
    const n = cards.length;
    const STEPS = 6;        // かたまりを引き抜いて重ねる回数
    const STEP_MS = 300;    // 1回あたりの時間(短いほど速い)
    const OUT_Y = 4.6 * dir;      // 引き抜くときに、手前(画面の下)へずらす距離(cqw)
    const total = STEPS * STEP_MS;
    const zOf = (i) => (i - (n - 1) / 2) * PILE_STEP;
    const tf = (y, z, rot, x) => 'translateX(' + (x || 0) + 'cqw) translateY(' + y + 'cqw) translateZ(' + z + 'cqw) rotateZ(' + (rot || 0) + 'deg)';

    let order = cards.map((_, i) => i);   // いまの山の並び(下から)。中身は cards の番号
    const frames = cards.map((_, i) => [{ offset: 0, transform: tf(0, zOf(i), 0) }]);
    const at = (t) => t / total;
    for (let step = 0; step < STEPS; step++) {
      const t0 = step * STEP_MS;
      const m = Math.max(2, Math.min(n - 1, Math.round(n * (0.35 + Math.random() * 0.35))));   // 山の3〜7割ほどを一度に動かす
      const packet = order.slice(0, m);
      const rest = order.slice(m);
      const nextOrder = rest.concat(packet);
      const pTilt = (Math.random() * 2 - 1) * 2.5;      // 束ぜんたいで同じ傾き・同じ距離で動く
      const pDy = OUT_Y * (0.8 + Math.random() * 0.4);
      const pDx = (Math.random() * 2 - 1) * 0.6;
      packet.forEach((e, j) => {
        const f = frames[e];
        const lag = j * 0.4;   // 束のまま、ほぼ同時に動く                                           // かたまりの中で、少しずつ遅れてついてくる
        const tilt = pTilt, dy = pDy, dx = pDx;
        f.push({ offset: at(t0), transform: tf(0, zOf(j), 0), easing: 'ease-out' });
        f.push({ offset: at(t0 + 0.30 * STEP_MS + lag), transform: tf(dy, zOf(j), tilt, dx), easing: 'ease-in-out' });
        f.push({ offset: at(t0 + 0.62 * STEP_MS + lag), transform: tf(dy * 0.5, zOf(n - 1) + 2.4, tilt / 2, dx / 2), easing: 'ease-in' });
        f.push({ offset: at(t0 + STEP_MS), transform: tf(0, zOf(rest.length + j), 0) });
      });
      rest.forEach((e, r) => {
        const f = frames[e];
        f.push({ offset: at(t0), transform: tf(0, zOf(m + r), 0) });
        f.push({ offset: at(t0 + 0.30 * STEP_MS), transform: tf(0, zOf(m + r), 0), easing: 'ease-in-out' });
        f.push({ offset: at(t0 + 0.60 * STEP_MS), transform: tf(0, zOf(r), 0) });
        f.push({ offset: at(t0 + STEP_MS), transform: tf(0, zOf(r), 0) });
      });
      order = nextOrder;
    }
    const anims = cards.map((el, e) => {
      const f = frames[e].slice();
      f.push({ offset: 1, transform: tf(0, zOf(order.indexOf(e)), 0) });
      return el.animate(f, { duration: total, fill: 'forwards' });
    });
    await Promise.all(anims.map(a => a.finished.catch(() => null)));
    anims.forEach(a => a.cancel());
  }
  async function shuffleDeck() {
    if (busy || deckCount < 2) return;
    busy = true;
    updateDevButtons();
    await shuffleAnim('bfDeckPile', 1);
    busy = false;
    updateDevButtons();
  }

  // ドロー: 山札の一番上のカードが、裏向きで持ち上がり、くるっと表に返りながら手札へ飛んでいく
  async function drawCardAnim(card, ms) {
    const pile = document.getElementById('bfDeckPile');
    const startRect = pile.querySelector('.bf-face-top').getBoundingClientRect();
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
    fly.innerHTML = '<div class="bf-fly-back"></div><div class="bf-fly-front"><span class="bf-cost">' + cardCost(card) + '</span><span class="bf-hand-number"></span><span class="bf-hand-name"></span></div>';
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
      { transform: P + 'translate(' + sx + 'px,' + sy + 'px) scale(' + (startRect.width / w) + ') rotate(0deg) rotateX(' + tilt + 'deg)', offset: 0, easing: 'cubic-bezier(0.4, 0, 0.8, 0.9)' },
      // 画面の下端まで来たら、止まらずにそのまま、めくりながら手札へ入る
      { transform: P + 'translate(' + sx + 'px,' + slideY + 'px) scale(1) rotate(0deg) rotateX(0deg)', offset: 0.4, easing: 'cubic-bezier(0.3, 0.2, 0.2, 1)' },
      { transform: P + 'translate(0px,0px) scale(1) rotate(' + rot + 'deg) rotateX(-180deg)', offset: 1 }
    ], { duration: ms || 900, fill: 'forwards' });
    await anim.finished.catch(() => null);
    fly.remove();
    newEl.style.visibility = '';
  }
  // 手札のカードを、まず1か所に重ねて1つの山にし、その山ごと山札の上へ重ねる演出。
  //   ①手札のまんなかへ集まりながら裏返り、カードの厚みぶん少しずつずらして、1つの山になる
  //   ②その山が、山札の上へ移って重なる(このあと、シャッフルの演出につながる)
  async function returnHandAnim(ms) {
    const pile = document.getElementById('bfDeckPile');
    const els = Array.from(document.getElementById('bfHand').children);
    if (!pile || !els.length) return;
    const startRect = (pile.querySelector('.bf-face-top') || pile).getBoundingClientRect();
    const stage = document.getElementById('battleStage');
    const sr = stage.getBoundingClientRect();
    const items = els.map((el, i) => {
      const card = handCards[i];
      if (!card) return null;
      const r = el.getBoundingClientRect();
      return { el, card, w: el.offsetWidth, h: el.offsetHeight, tx: r.left + r.width / 2, ty: r.top + r.height / 2, rot: parseFloat(el.style.getPropertyValue('--offset')) * 3 };
    }).filter(Boolean);
    // 山になる場所 = 手札のまんなか
    const gx = items.reduce((s, it) => s + it.tx, 0) / items.length;
    const gy = items.reduce((s, it) => s + it.ty, 0) / items.length;
    const flies = items.map((it, i) => {
      const { w, h, tx, ty } = it;
      const sx = startRect.left + startRect.width / 2 - tx;
      const sy = startRect.top + startRect.height / 2 - ty;
      const ratio = Math.min(1, (startRect.height / startRect.width) / (h / w));
      const tilt = Math.acos(ratio) * 180 / Math.PI;
      const fly = document.createElement('div');
      fly.className = 'bf-fly';
      fly.style.width = w + 'px'; fly.style.height = h + 'px';
      fly.style.left = (tx - sr.left - w / 2) + 'px'; fly.style.top = (ty - sr.top - h / 2) + 'px';
      fly.innerHTML = '<div class="bf-fly-back"></div><div class="bf-fly-front"><span class="bf-cost">' + cardCost(it.card) + '</span><span class="bf-hand-number"></span><span class="bf-hand-name"></span></div>';
      fly.querySelector('.bf-hand-number').textContent = it.card.number;
      fly.querySelector('.bf-hand-name').textContent = it.card.name;
      stage.appendChild(fly);
      it.el.style.visibility = 'hidden';
      const THICK = 1.6, SPREAD = 0.5;   // カード1枚ぶんの厚み(px)と、横のずれ(px)
      // 遠近感(perspective)は、移動したあとの場所を中心に掛ける(translate を先に書く)。
      // 先に perspective を書くと、出発位置のちがうカードごとに消失点がずれて、山札の上でカードどうしの形がずれてしまう
      const T = (x, y, sc, rot, rx) => 'translate(' + x + 'px,' + y + 'px) perspective(900px) scale(' + sc + ') rotate(' + rot + 'deg) rotateX(' + rx + 'deg)';
      const sc = startRect.width / w;
      return {
        fly,
        from: T(0, 0, 1, it.rot, -180),
        stack: T(gx - tx + i * SPREAD, gy - ty - i * THICK, 1, 0, 0),
        moved: T(sx + i * SPREAD, sy - i * THICK, sc, 0, tilt),   // 山のまま(厚みも形もそのまま)山札の上へ
        to: T(sx, sy, sc, 0, tilt)                               // 最後に、1枚ずつの厚みをなくして、ぴったり重なる
      };
    });
    // 全部のカードを同じ瞬間に動かす(ずらさない)。0〜0.4: 集まって山になる / 0.4〜0.5: 山のまま少し止まる / 0.5〜0.88: 山ごと山札へ / 0.88〜1: ぴったり重なる
    const anims = flies.map(f => f.fly.animate([
      { transform: f.from, offset: 0, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' },
      { transform: f.stack, offset: 0.4 },
      { transform: f.stack, offset: 0.5, easing: 'cubic-bezier(0.5, 0, 0.7, 1)' },
      { transform: f.moved, offset: 0.88, easing: 'ease-out' },
      { transform: f.to, offset: 1 }
    ], { duration: ms || 1500, fill: 'forwards' }));
    await Promise.all(anims.map(a => a.finished.catch(() => null)));
    flies.forEach(f => f.fly.remove());
  }
  // テストプレイ: 山札に触れると、好きなカードを選んで手札に引ける
  let testDestroy = false;
  function pickTestCard() {
    return new Promise(resolve => {
      const o = overlayEl();
      o.textContent = '';
      const box = document.createElement('div');
      box.className = 'bf-ask bf-picker';
      box.innerHTML = '<div class="bf-ask-title">引くカードを選んでください</div><div class="bf-picker-grid"></div><div class="bf-ask-buttons"></div>';
      const tagLabel = (c) => { const t = TAG_GROUPS[0].tags.find(t => c.tags.includes(t.id)); return t ? t.label : ''; };
      CARDS.filter(c => getCardType(c) !== 'anima').slice().sort((a, b) => a.number - b.number).forEach(c => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bf-picker-card';
        btn.innerHTML = '<b></b><span></span><i></i>';
        btn.querySelector('b').textContent = c.number;
        btn.querySelector('span').textContent = c.name;
        btn.querySelector('i').textContent = tagLabel(c) + (c.cost != null ? ' / コスト' + c.cost : '');
        btn.addEventListener('click', () => { hideOverlay(); resolve(c); });
        box.querySelector('.bf-picker-grid').appendChild(btn);
      });
      const cancel = document.createElement('button');
      cancel.type = 'button'; cancel.className = 'menu-btn back'; cancel.textContent = 'やめる';
      cancel.addEventListener('click', () => { hideOverlay(); resolve(null); });
      box.querySelector('.bf-ask-buttons').appendChild(cancel);
      o.appendChild(box);
      o.classList.remove('hidden');
    });
  }
  async function drawCard() {
    if (!canDraw()) return;
    let picked = null;
    if (!gameActive) { picked = await pickTestCard(); if (!picked || !canDraw()) return; }
    busy = true;
    updateDevButtons();
    const pool = CARDS.filter(c => getCardType(c) === 'normal');
    const run = runId;
    await drawCardAnim(gameActive ? ownDeck.shift() : Object.assign({}, picked), 900);   // 同じカードでも、1枚ずつ別のもの(コピー)にする
    if (run !== runId) return;
    if (gameActive) turn.drew = true;
    busy = false;
    updateDevButtons();
    tutEvent('draw');
  }


  // ===== ゲーム開始の流れ =====
  // ①お互い同時に、アニマを抜いた51枚をシャッフルして山札へ → 上から10枚をライフ、1枚をマナへ
  // ②残りの山札の上から5枚を手札に引く → 「このまま/引き直す(1回だけ)」を選ぶ
  // ③お互いの準備が終わったらコイントス(先攻/後攻は投げる前に決まっていて、先攻は表・後攻は裏が出る)
  // ④先攻/後攻の表示 → 対戦開始 → アニマゾーンのアニマを表向きで公開
  // ※ いまは相手側を、この画面の中で自動で動かしています(通信でつなぐのは、あとで)
  let runId = 0;
  let ownDeck = [];
  let oppHandN = 0;
  const CANCEL = { cancelled: true };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const overlayEl = () => document.getElementById('bfOverlay');
  function hideOverlay() { const o = overlayEl(); o.classList.add('hidden'); o.classList.remove('top', 'low'); o.textContent = ''; }
  function shuffled(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  // 仮のデッキ(アニマを抜いた51枚。図鑑のカードを繰り返して並べる)
  // カードidの一覧 → { deck: 山札のカード(アニマ以外), anima }
  function deckFromIds(ids) {
    const cards = ids.map(id => CARDS.find(c => c.id === id)).filter(Boolean).map(c => Object.assign({}, c));
    const anima = cards.find(c => getCardType(c) === 'anima') || null;
    return { deck: cards.filter(c => c !== anima), anima };
  }
  function buildTestDeck() {
    const pool = CARDS.filter(c => getCardType(c) !== 'anima');
    const list = [];
    // 同じカードでも1枚ずつ別のもの(コピー)にする。同じナンバーが手札に複数あっても、1枚だけ出せるように
    for (let i = 0; i < 51; i++) list.push(Object.assign({}, pool[i % pool.length]));
    return list;
  }
  async function showBanner(text, ms, big) {
    const o = overlayEl();
    o.textContent = '';
    const b = document.createElement('div');
    b.className = 'bf-banner' + (big ? ' big' : '');
    b.textContent = text;
    o.appendChild(b);
    o.classList.remove('hidden');
    await sleep(ms);
    hideOverlay();
  }
  function showWait(text) {
    const o = overlayEl();
    o.textContent = '';
    const w = document.createElement('div');
    w.className = 'bf-wait';
    w.textContent = text;
    o.appendChild(w);
    o.classList.remove('hidden');
  }
  // 手札を引き直すか聞く。引き直すなら true
  function askMulligan() {
    return new Promise(resolve => {
      const o = overlayEl();
      o.textContent = '';
      const box = document.createElement('div');
      box.className = 'bf-ask';
      box.innerHTML = '<div class="bf-ask-title">この手札で始めますか?</div>' +
        '<div class="bf-ask-note">引き直しは1度だけ。手札5枚を山札に戻してシャッフルし、5枚引き直します。</div>' +
        '<div class="bf-ask-buttons"></div>';
      const buttons = box.querySelector('.bf-ask-buttons');
      [['このままにする', false], ['引き直す', true]].forEach(([label, value]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'menu-btn back';
        btn.textContent = label;
        btn.addEventListener('click', () => { hideOverlay(); resolve(value); });
        buttons.appendChild(btn);
      });
      o.appendChild(box);
      o.classList.remove('hidden');
    });
  }
  // コイントス。先攻なら必ず表、後攻なら必ず裏が出る
  async function tossCoin(heads) {
    const o = overlayEl();
    o.textContent = '';
    const wrap = document.createElement('div');
    wrap.className = 'bf-coin-wrap';
    wrap.innerHTML = '<div class="bf-coin"><div class="bf-coin-face"></div><div class="bf-coin-face tails"></div></div>';
    const label = document.createElement('div');
    label.className = 'bf-coin-label';
    label.style.visibility = 'hidden';
    o.append(wrap, label);
    o.classList.remove('hidden');
    const coin = wrap.firstElementChild;
    const end = 360 * 5 + (heads ? 0 : 180);
    const anim = coin.animate([
      { transform: 'translateY(0) rotateX(0deg)', easing: 'ease-out' },
      { transform: 'translateY(-8cqw) rotateX(' + (end * 0.5) + 'deg)', offset: 0.45, easing: 'ease-in' },
      { transform: 'translateY(0) rotateX(' + end + 'deg)' }
    ], { duration: 2000, fill: 'forwards' });
    await anim.finished.catch(() => null);
    // 3Dの回転の描画に頼らず、最後は結果の面だけをまっすぐ表示する(表なら表、裏なら裏)
    anim.cancel();
    const faces = wrap.querySelectorAll('.bf-coin-face');
    faces[0].style.display = heads ? '' : 'none';
    faces[1].style.display = heads ? 'none' : '';
    faces[1].style.transform = 'none';
    label.style.visibility = '';
    await sleep(1100);
    hideOverlay();
  }
  // アニマを、裏向きから表向きへめくって公開する
  async function revealAnima(zone, card) {
    const half = { duration: 260, fill: 'forwards' };
    await zone.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(90deg)' }], { ...half, easing: 'ease-in' }).finished.catch(() => null);
    fillAnimaSlot(zone, card, false);
    const back = zone.animate([{ transform: 'rotateY(-90deg)' }, { transform: 'rotateY(0deg)' }], { ...half, easing: 'ease-out' });
    await back.finished.catch(() => null);
    back.cancel();
  }


  // ===== チュートリアル =====
  // 固定のデッキ・手札で、案内に沿って操作する。相手の動きも決まった形(TUT.on のあいだは、相手のランダムをやめる)。
  // TUT.allow に入っている操作だけが、いまできる(draw / mana / tap / summon / chain / cast / attack / next / ether / move / anima)
  const TUT = { on: false, allow: new Set(), zoneOnly: null, waiters: [], hl: [], gate: null, open: () => {} };
  const tutOk = (a) => !TUT.on || TUT.allow.has(a);
  function tutEvent(name) {
    if (!TUT.on) return;
    TUT.waiters = TUT.waiters.filter(w => { if (w.name !== name) return true; w.resolve(); return false; });
  }
  const tutWait = (name) => new Promise(resolve => TUT.waiters.push({ name, resolve }));
  function tutClearHl() { document.querySelectorAll('.tut-hl').forEach(e => e.classList.remove('tut-hl')); }
  function tutHighlight(list) {
    tutClearHl();
    (list || []).forEach(t => {
      if (typeof t === 'object' && t.hand != null) document.querySelectorAll('#bfHand .bf-hand-card').forEach(el => { const n = el.querySelector('.bf-hand-number'); if (n && n.textContent === String(t.hand)) el.classList.add('tut-hl'); });
      else document.querySelectorAll(t).forEach(el => el.classList.add('tut-hl'));
    });
  }
  function tutCoach() {
    let c = document.getElementById('tutCoach');
    if (!c) {
      c = document.createElement('div');
      c.id = 'tutCoach';
      c.className = 'tut-coach hidden';
      c.innerHTML = '<div class="tut-coach-step"></div><div class="tut-coach-text"></div><div class="tut-coach-buttons"></div>';
      screen.appendChild(c);
    }
    return c;
  }
  // 案内を出す。opts: { hl: 強調する場所, allow: できる操作, zone: 召喚できる場所, buttons: [[ラベル, 値]] }。buttons があれば、押された値を返す
  function tutSay(text, opts) {
    opts = opts || {};
    const c = tutCoach();
    c.classList.remove('hidden');
    c.querySelector('.tut-coach-step').textContent = opts.step || '';
    c.querySelector('.tut-coach-text').textContent = text;
    const box = c.querySelector('.tut-coach-buttons');
    box.textContent = '';
    TUT.allow = new Set(opts.allow || []);
    TUT.zoneOnly = opts.zone || null;
    tutHighlight(opts.hl);
    updateDevButtons();
    if (!opts.buttons) return Promise.resolve(null);
    return new Promise(resolve => {
      opts.buttons.forEach(([label, value]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'menu-btn back';
        b.textContent = label;
        b.addEventListener('click', () => { box.textContent = ''; resolve(value); });
        box.appendChild(b);
      });
    });
  }
  function tutStop() {
    TUT.waiters = []; TUT.allow = new Set(); TUT.zoneOnly = null;
    tutClearHl();
    const c = document.getElementById('tutCoach');
    if (c) c.classList.add('hidden');
  }
  function buildTutorialDeck(mine) {
    const get = (id) => Object.assign({}, CARDS.find(c => c.id === id));
    // 上から: ライフ10枚 → マナ1枚 → 手札5枚 → 1ターン目以降に引くカード
    const ids = mine
      ? [].concat(Array(10).fill('card_003'), ['card_003'], ['card_001', 'card_001', 'card_003', 'card_016', 'card_010'], ['card_001'], Array(12).fill('card_003'))
      : [].concat(Array(10).fill('card_003'), ['card_003'], ['card_001', 'card_001', 'card_003', 'card_003', 'card_003'], ['card_001'], Array(12).fill('card_003'));
    return ids.map(get);
  }
  async function tutorialScript(S, run) {
    const alive = () => run === runId && TUT.on;
    const ok = async (text, opts) => { if (alive()) await tutSay(text, Object.assign({ buttons: [['つぎへ', true]] }, opts)); };
    await ok('チュートリアルへようこそ! 実際の盤面を使って、ゲームの流れを覚えましょう。\n相手のライフ(右上の10枚)をアタックで減らしていくのが、このゲームの目的です。', { step: 'はじめに' });
    await ok('下に並んでいるのが「手札」、左下が「マナ」、右下が「山札・墓地」です。\n左上の10枚が自分の「ライフ」で、アタックを受けると1枚ずつ手札に加わります。', { step: 'はじめに', hl: ['#bfHand', '#bfMana', '#bfLife'] });
    await ok('1ターンは「スタンド → メイン → アタック → エンド」の4つのフェイズで進みます。右の「次のフェイズへ」ボタンで進めます。', { step: 'ターンの流れ', hl: ['#bfPhase'] });
    // ---- 1ターン目 ----
    { const standP = tutWait('phase:stand'); TUT.open(); await S(standP); }
    await tutSay('【スタンドフェイズ】手札を1枚、マナゾーンにドラッグして置きましょう。マナは、カードを使うためのコストになります。1ターンに1枚まで置けます。\n「知識の探求」を左下のマナゾーンへドラッグしてください。', { step: 'ターンの流れ ①', hl: [{ hand: 10 }, '#bfMana'], allow: ['mana'] });
    await S(tutWait('mana'));
    await ok('マナが2枚になりました。ちなみに、マナをアニマの上にドラッグすると「エーテル」が溜まります。エーテルは、相手のユニットを破壊しても溜まり、5つ溜まるとアニマを場に召喚できます(今回は使いません)。', { step: 'ターンの流れ ①', hl: ['#bfAnimaPanel'] });
    await tutSay('「メインフェイズへ」を押してください。', { step: 'ターンの流れ ①', hl: ['#bfPhaseNext'], allow: ['next'] });
    await S(tutWait('phase:main'));
    await tutSay('【メインフェイズ】ここでカードを使います。まず、コストにするマナをクリックして、横向き(レスト)にしてください。「見習い兵士」はコスト1です。', { step: 'ターンの流れ ②', hl: ['#bfMana'], allow: ['tap'] });
    await S(tutWait('tap'));
    await tutSay('次に、手札の「見習い兵士」を、アタックライン(手前の3枠)にドラッグして召喚しましょう。', { step: 'ターンの流れ ②', hl: [{ hand: 1 }, '#bfAttack'], allow: ['summon'], zone: 'attack' });
    await S(tutWait('summon'));
    await ok('ユニットを召喚できました。出したばかりのユニットは「召喚酔い」で、次の自分のターンまでアタックできません。\nアタックできるのは、アタックラインのユニットだけです。待機ライン(奥の5枠)は控えの場所です。', { step: 'ターンの流れ ②', hl: ['#bfAttack', '#bfStandby'] });
    await tutSay('「アタックフェイズへ」を押してください。', { step: 'ターンの流れ ②', hl: ['#bfPhaseNext'], allow: ['next'] });
    await S(tutWait('phase:attack'));
    await tutSay('【アタックフェイズ】今回は、召喚したばかりでアタックできません。「エンドフェイズへ」を押してください。', { step: 'ターンの流れ ③', hl: ['#bfPhaseNext'], allow: ['next'] });
    await S(tutWait('phase:end'));
    await tutSay('【エンドフェイズ】ターンの終わりです。「ターンを終える」を押すと、相手のターンになります。', { step: 'ターンの流れ ④', hl: ['#bfPhaseNext'], allow: ['next'] });
    await S(tutWait('oppturn'));
    await tutSay('相手のターンです。相手も、マナを置いてユニットを召喚します。しばらく見ていましょう。', { step: '相手のターン' });
    // ---- 2ターン目 ----
    await S(tutWait('phase:stand'));
    await tutSay('【スタンドフェイズ】ドローは、スタンドフェイズに山札へ触れて1枚引きます。山札をクリックしてください。', { step: '2ターン目', hl: ['#bfDeckZone'], allow: ['draw'] });
    await S(tutWait('draw'));
    await tutSay('もう1枚、マナを置きましょう。「見習い兵士」をマナゾーンへドラッグしてください。', { step: '2ターン目', hl: [{ hand: 1 }, '#bfMana'], allow: ['mana'] });
    await S(tutWait('mana'));
    await tutSay('「メインフェイズへ」を押してください。', { step: '2ターン目', hl: ['#bfPhaseNext'], allow: ['next'] });
    await S(tutWait('phase:main'));
    await ok('【チェーン】アニマの上の「チェーンゾーン」に、「チェーン」を持つスペルを裏向きで1枚だけセットできます。\nセットにも、使うときと同じコストを払います。セットしたカードは、相手のアタックに対して、コストなしで発動できます。中身は相手には見えず、自分はクリックでいつでも見られます。', { step: 'チェーン', hl: ['#bfChain'] });
    await tutSay('チェーンを持つカード「備えの一手」(コスト1)をセットしましょう。まず、マナを1枚クリックしてレストにしてください。', { step: 'チェーン', hl: ['#bfMana'], allow: ['tap'] });
    await S(tutWait('tap'));
    await tutSay('「備えの一手」を、アニマの上の「チェーン」ゾーンへドラッグしてください。', { step: 'チェーン', hl: [{ hand: 16 }, '#bfChain'], allow: ['chain'] });
    await S(tutWait('chainset'));
    await ok('セットできました。裏向きのカードは、クリックするといつでも中身を見られます。\nでは、アタックに進みましょう。', { step: 'チェーン', hl: ['#bfChain'] });
    await tutSay('「アタックフェイズへ」を押してください。', { step: 'アタック', hl: ['#bfPhaseNext'], allow: ['next'] });
    await S(tutWait('phase:attack'));
    await tutSay('1ターン目に召喚した「見習い兵士」は、もうアタックできます。相手のライフ(右上)へドラッグして、アタックしましょう。', { step: 'アタック', hl: ['#bfAttack .bf-slot.filled', '#oppLifePanel'], allow: ['attack'] });
    await S(tutWait('attack'));
    await ok('ライフが1枚減りました。ライフが減ると、そのカードは持ち主の手札に加わります。相手のライフが0の状態でアタックが通ると勝ちです。', { step: 'アタック', hl: ['#oppLifePanel'] });
    await tutSay('「エンドフェイズへ」を押してください。', { step: 'アタック', hl: ['#bfPhaseNext'], allow: ['next'] });
    await S(tutWait('phase:end'));
    await tutSay('「ターンを終える」を押してください。次は、相手のアタックに、チェーンを発動してみましょう。', { step: 'アタック', hl: ['#bfPhaseNext'], allow: ['next'] });
    await S(tutWait('oppturn'));
    await tutSay('相手のターンです。相手が召喚したユニットが、アタックしてきます。', { step: '相手のアタック' });
    const hit = await S(Promise.race([tutWait('chainprompt').then(() => 'chain'), tutWait('oppend').then(() => 'end')]));
    if (hit === 'chain') {
      await tutSay('相手のユニットがアタックしてきました! セットしているチェーンの出番です。「発動する」を押してください。', { step: 'チェーン' });
      await S(tutWait('chainused'));
      await tutSay('チェーンが発動しました(1枚ドロー)。発動したカードは墓地へ行きます。', { step: 'チェーン' });
      await S(tutWait('oppend'));
    }
    const reward = window.claimTutorialReward ? await window.claimTutorialReward() : null;   // 初回だけ 3000夢晶石
    const done = await tutSay('チュートリアルはここまでです。お疲れさまでした!' + (reward === 'given' ? '\nはじめてクリアしたお祝いに、3,000夢晶石をプレゼントします! ショップでスターターデッキを買えます。' : '') + '\nこのあとは、デッキを組んで、ルームマッチやCPU戦で遊んでみましょう。', { step: 'おわり', buttons: [['ロビーへ戻る', true]] });
    if (window.setTutorialDone) window.setTutorialDone();
    if (run === runId) closeBattle();
  }

  // ===== 対人バトル(ルームマッチ) =====
  // しくみ: それぞれの画面で、自分の側を動かす。相手の側は、相手が送ってくる「盤面の写し(snap)」を表示する。
  //   ・自分の盤面が変わると、公開してよい情報(場・マナ・枚数・墓地の一番上など)だけを、相手へ送る。手札と山札・ライフの中身は送らない
  //   ・ターンの進み(phase / endTurn)、アタック(attack → attackGo → attackHit → attackDone)は、順番に届くメッセージでやり取りする
  //   ・勝敗は、負けたほうが gameEnd を送って決める
  const cardPack = (c) => {   // カードは、番号と、元のカードから変わっている項目だけを送る
    const base = CARDS.find(x => x.id === c.id);
    if (!base) return c;
    const d = { id: c.id };
    Object.keys(c).forEach(k => { if (k !== 'id' && JSON.stringify(c[k]) !== JSON.stringify(base[k])) d[k] = c[k]; });
    return d;
  };
  const cardUnpack = (d) => Object.assign({}, CARDS.find(x => x.id === d.id), d);
  function mySnap() {
    const ent = (e) => e && { c: cardPack(e.card), r: e.rested ? 1 : 0, s: e.sick ? 1 : 0, d: e.damage || 0, w: (e.weapons || []).map(cardPack), u: (e.under || []).map(cardPack), ml: e.moveLock ? 1 : 0, ab: e.atkBoost || 0, tb: e.atkTurnBoost || 0, ap: e.atkPerm || 0, hp2: e.hpPerm || 0, tn: e.taunting ? 1 : 0, cu: e.cursed ? 1 : 0, az: e.atkZero ? 1 : 0, lv: e.lover ? 1 : (e.loverEntry ? 2 : 0) };
    return {
      h: handCards.length, dk: ownDeck.length, lf: ownLife.length,
      mn: manaCards.map(m => ({ c: cardPack(m.card), t: m.tapped ? 1 : 0, l: m.locked ? 1 : 0, q: m.quick ? 1 : 0, cu: m.cursed ? 1 : 0 })),
      et: ether, ah: animaHome ? 1 : 0, g: ownGrave.length ? cardPack(ownGrave[ownGrave.length - 1]) : null, gn: ownGrave.length, gr: ownGrave.filter(c => (c.tags || []).includes('race_ghost')).length, ch: chainSet ? 1 : 0,
      f: { attack: field.attack.map(ent), standby: field.standby.map(ent) }
    };
  }
  function pvpTouch() {   // 盤面が変わったら、少し待ってから(まとめて)相手へ送る
    if (!pvp || pvp.touchT || pvp.over) return;
    pvp.touchT = setTimeout(() => { pvp.touchT = null; if (pvp && !pvp.over) pvp.net.send({ t: 'snap', s: mySnap() }); }, 40);
  }
  function pvpSend(d) {   // 盤面の写しが送りそびれていたら、先に送ってから、このメッセージを送る(順番を守る)
    if (!pvp || pvp.over) return;
    if (pvp.touchT) { clearTimeout(pvp.touchT); pvp.touchT = null; pvp.net.send({ t: 'snap', s: mySnap() }); }
    pvp.net.send(d);
  }
  function pvpFlushWaiters() {
    if (!pvp) return;
    pvp.waiters = pvp.waiters.filter(w => {
      const i = pvp.inbox.findIndex(w.pred);
      if (i < 0) return true;
      w.resolve(pvp.inbox.splice(i, 1)[0]);
      return false;
    });
  }
  const pvpWait = (pred) => new Promise(resolve => { pvp.waiters.push({ pred, resolve }); pvpFlushWaiters(); });
  function pvpOnMsg(d) {
    if (!pvp) return;
    if (d.t === 'snap') { pvp.lastSnap = d.s; applyOppSnap(d.s); return; }
    if (d.t === 'gameEnd') { if (!matchOver && gameActive) endGame(!!d.youWin, true); return; }
    if (d.t === 'cue') { pvp.cueP = (pvp.cueP || Promise.resolve()).then(() => playCue(d)).catch(() => null); return; }
    if (d.t === 'cmd') { runCmd(d); return; }
    if (d.t === 'handReq') { flashNote('相手の' + (d.name || 'カード') + ' の効果で、手札を見られました'); pvpSend({ t: 'handShow', ids: handCards.map(c => c.id) }); return; }
    if (d.t === 'oppLost') { if (animaHome && ether < ETHER_MAX) { ether++; renderEther(ether - 1); } return; }   // 相手のユニットが破壊された: こちらのエーテルが溜まる
    pvp.inbox.push(d);
    pvpFlushWaiters();
  }
  // 相手の演出(スペルの発動・エーススペックの登場など): 届いた順に、1つずつ見せる
  async function playCue(d) {
    if (!pvp) return;
    if (d.k === 'cast') await castVisual(cardUnpack(d.c), '相手の' + d.kind);
    else if (d.k === 'ace') await aceCutin(cardUnpack(d.c), d.label, true);
    else if (d.k === 'banner') await showBanner(d.text, 1400);
    else if (d.k === 'shuffle') await shuffleAnim('oppDeckPile', -1);
    else if (d.k === 'look') pvp.look = await centerDraw(Array.from({ length: d.n }, () => CARDS[0]), pileTopRect('oppDeckPile'), null, { faceDown: true });   // 何のカードかは分からないよう、裏向きで並べる
    else if (d.k === 'lookEnd') {
      const sh = pvp.look; pvp.look = null;
      if (!sh || !sh.length) return;
      const n = Math.min(d.n || 0, sh.length), picked = sh.slice(0, n), rest = sh.slice(n);
      await oppPickAnim(picked[0]);   // 少し考えて、選んだ1枚が持ち上がる
      const r = document.getElementById('oppHand').getBoundingClientRect();
      await Promise.all([
        ...picked.map(x => d.to === 'hand'
          ? centerMove(x, { x: r.left + r.width / 2 - x.tx, y: r.top + r.height / 2 - x.ty, sc: Math.min(1, r.width / x.w / 3), rx: 0 }, 700, 'cubic-bezier(0.3, 0.2, 0.2, 1)').then(() => x.fly.remove())   // 手札へ
          : x.fly.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, fill: 'forwards' }).finished.catch(() => null).then(() => x.fly.remove())),   // 場に召喚: すっと消える(場には本物のカードが出る)
        centerGatherTo(rest, pileTopRect('oppDeckPile'), true)   // 残りは、山札へ戻る
      ]);
    }
  }
  // 相手の効果で、こちらの盤面を変える命令(相手が選んだ対象に、効果をかける)
  function runCmd(d) {
    if (d.n === 'destroyUnit') {
      const e = field[d.zone] && field[d.zone][d.index];
      if (e) { flashNote('呪縛の怨霊の効果で、「' + e.card.name + '」はみちづれになりました'); sleep(500).then(() => destroyUnit('own', e)); }
    }
    if (d.n === 'curseUnit') {
      const e = field[d.zone] && field[d.zone][d.index];
      if (e) { e.cursed = true; renderField(); flashNote('呪縛の怨霊の効果で、「' + e.card.name + '」は、次のターン終了まで使えません'); }
    }
    if (d.n === 'curseMana') {
      (d.idx || []).forEach(i => { if (manaCards[i]) manaCards[i].cursed = true; });
      renderMana(); flashNote('呪縛の怨霊の効果で、マナ2枚が、次のターン終了まで使えません');
    }
    if (d.n === 'lock') {
      const e = field[d.zone] && field[d.zone][d.index];
      if (e) { e.moveLock = true; renderField(); flashNote('「' + e.card.name + '」は、次のターン終了まで移動できません'); }
    }
  }
  function applyOppSnap(s) {
    const un = (e) => e && { card: cardUnpack(e.c), rested: !!e.r, sick: !!e.s, damage: e.d, weapons: e.w.map(cardUnpack), under: e.u.map(cardUnpack), moveLock: !!e.ml, atkBoost: e.ab, atkTurnBoost: e.tb, atkPerm: e.ap || 0, hpPerm: e.hp2 || 0, taunting: !!e.tn, cursed: !!e.cu, atkZero: !!e.az, lover: e.lv === 1, hasLover: e.lv === 2 };
    const fkey = JSON.stringify(s.f);
    if (fkey !== pvp.fkey) {
      pvp.fkey = fkey;
      let jsz = null;
      const next = { attack: s.f.attack.map(un), standby: s.f.standby.map(un) };
      ['attack', 'standby'].forEach(z => next[z].forEach((e, i) => { const p = oppField[z][i]; if (e && !(p && p.card.id === e.card.id)) jsz = { zone: z, index: i }; }));
      // 同じカードが別の場所に動いただけなら、ライン移動の演出にする
      const froms = [];
      ['attack', 'standby'].forEach(z => next[z].forEach((e, i) => {
        if (!e) return;
        const p = oppField[z][i];
        if (p && p.card.id === e.card.id) return;
        const fz = z === 'attack' ? 'standby' : 'attack';
        const fi = oppField[fz].findIndex(q => q && q.card.id === e.card.id);
        if (fi >= 0) froms.push({ z, i, from: lineCenter('opp', fz, fi) });
      }));
      const count = (f) => f.attack.concat(f.standby).filter(Boolean).length;
      const isMove = froms.length > 0 && count(next) === count(oppField);
      oppField.attack = next.attack; oppField.standby = next.standby;
      if (isMove) { renderOppField(); froms.forEach(f => flyLine('opp', f.z, f.i, f.from)); }
      else renderOppField(jsz);
    }
    const mkey = JSON.stringify(s.mn);
    if (mkey !== pvp.mkey) {
      pvp.mkey = mkey;
      oppMana = s.mn.map(m => ({ card: cardUnpack(m.c), tapped: !!m.t, locked: !!m.l, quick: !!m.q, cursed: !!m.cu }));
      renderOppMana();
    }
    if (s.h !== oppHandCards.length) { oppHandCards = new Array(s.h).fill(null).map(() => ({ hidden: true })); oppHandN = s.h; renderOppHand(s.h); }
    if (s.lf !== oppLife.length) { oppLife = new Array(s.lf).fill(null).map(() => ({})); oppLifeN = s.lf; renderLife(s.lf, 'oppLife', null); }
    if (s.et !== oppEther || !!s.ah !== oppAnimaHome) { oppEther = s.et; oppAnimaHome = !!s.ah; renderEther(); }
    if (pvp.revealed && pvp.lastAh !== s.ah) { pvp.lastAh = s.ah; fillAnimaSlot(document.getElementById('oppAnima'), s.ah ? animaOf(1) : null, false); }
    const ghostN = s.gr || 0;   // 相手の墓地のゴーストの枚数(冥灯の墓守の計算用。中身は見せない)
    if (s.gn !== oppGrave.length || oppGrave.filter(c => c.tags).length !== ghostN) { oppGrave = new Array(s.gn).fill(null).map((_, i) => i < ghostN ? { tags: ['race_ghost'] } : {}); renderPile(document.getElementById('oppGravePile'), OPP_PILE_LOOK, s.g ? cardUnpack(s.g) : undefined); }
    const had = !!oppChainSet;
    if (s.ch && !had) { oppChainSet = { hidden: true, name: '?' }; renderChain('oppChainSlot'); }
    else if (!s.ch && had) {   // 相手がチェーンを発動したときは、発動の演出が終わるまで、セットしたカードを置いたまま見せる
      const run = pvp;
      (pvp.cueP || Promise.resolve()).then(() => sleep(300)).then(() => { if (pvp === run && pvp.lastSnap && !pvp.lastSnap.ch && oppChainSet) { oppChainSet = null; renderChain(); } });
    }
  }
  // 部屋を出る・バトルを閉じる
  function pvpClose() {
    if (!pvp) return;
    const p = pvp;
    pvp = null;
    p.over = true;
    if (p.touchT) clearTimeout(p.touchT);
    setTimeout(() => { try { p.net.close(); } catch (e) { /* 閉じるだけ */ } }, 3000);   // 最後のメッセージが届くまで、少し待つ
    screen.classList.remove('pvp-mode');
    if (p.onClose) p.onClose();
  }
  window.startPvpBattle = (cfg) => {
    openBattle();
    screen.classList.add('pvp-mode');
    applySleeve(cfg.sleeve);
    pvp = { host: cfg.host, mySlot: cfg.mySlot, myName: cfg.myName, oppName: cfg.oppName, myIds: cfg.myIds, oppIds: null, inbox: [], waiters: [], over: false, touchT: null, onClose: cfg.onClose, revealed: false };
    pvp.net = window.netOpen(cfg.roomId, cfg.battleId, pvpOnMsg, () => {   // 相手とのつながりが切れた
      if (!pvp || pvp.over || matchOver) return;
      if (gameActive) { showBanner('相手との接続が切れました', 1800).then(() => { if (!matchOver) endGame(true, true); }); }
      else { flashNote('相手との接続が切れました'); closeBattle(); }
    });
    startGame({ pvp: true });
  };
  // 相手のターン: 相手が送ってくるフェイズの合図と、アタックを、順番に受けて表示する
  async function remoteTurnFlow(S) {
    turn.my = false; turn.phase = null; turn.oppPhase = null;
    updateDevButtons();
    await S(showBanner('相手のターン', 1300));
    for (;;) {
      const m = await S(pvpWait(x => x.t === 'phase' || x.t === 'attack' || x.t === 'endTurn'));
      if (m.t === 'phase') { turn.oppPhase = m.p; updatePhaseUI(); await S(phaseCutIn(m.p, true)); }
      else if (m.t === 'attack') await S(handleRemoteAttack(S, m));
      else { turn.oppPhase = null; updatePhaseUI(); return; }
    }
  }
  // 相手のアタックを受ける(こちらが守る側)。チェーンを発動するか聞き、ライフかユニットへの攻撃を解決して、結果を返す
  async function handleRemoteAttack(S, m) {
    const run = runId;
    const label = m.k === 'life' ? 'ライフ' : '「' + (field[m.tz][m.ti] ? field[m.tz][m.ti].card.name : '?') + '」';
    attackNegated = false;
    if (chainSet && !m.ig) await S(offerChain(S, m.name, label));   // 能力を受けない攻撃(ig)には、チェーンを使えない
    const negated = attackNegated; attackNegated = false;   // チェーンでアタックを無効化したら、攻撃側にも伝える
    pvpSend(negated ? { t: 'attackGo', negate: true } : { t: 'attackGo' });
    const hit = await S(pvpWait(x => x.t === 'attackHit'));
    if (negated) { pvpSend({ t: 'attackDone', cancel: true }); return; }
    // 待っているあいだに盤面が描き直されるので、カードの要素は、待ったあとで探し直す(古い要素だと、画面の左上から線が飛ぶ)
    const atkEl = document.getElementById(m.fz === 'attack' ? 'oppAttack' : 'oppStandby').children[m.fi];
    const targetEl = m.k === 'life' ? document.getElementById('bfLife').closest('.bf-life') : fieldEl('own', field[m.tz][m.ti]);
    if (atkEl && targetEl) await S(lunge(atkEl, targetEl));
    if (hit.cancel) { pvpSend({ t: 'attackDone', cancel: true }); return; }
    if (m.k === 'life') {
      if (!(m.hit > 0)) { pvpSend({ t: 'attackDone' }); return; }
      if (ownLife.length === 0) { pvpSend({ t: 'attackDone' }); endGame(false); return; }
      await S(damageLife('own', m.hit, run));
      pvpSend({ t: 'attackDone' });
    } else {
      const def = field[m.tz][m.ti];
      if (!def) { pvpSend({ t: 'attackDone', destroyed: false, defAtk: 0 }); return; }
      const dealt = m.atk * (m.dbl && (def.damage || 0) > 0 ? 2 : 1);   // 血追いの狩人: 傷を負ったユニットには2倍
      const defAtk = entryAtk(def) * (def.card.doubleVsDamaged && m.eDmg ? 2 : 1);
      const destroyed = await S(dealDamage('own', def, dealt, 260));
      if (!destroyed) flashNote('耐えた! 反撃で ' + defAtk + ' ダメージ');
      pvpSend({ t: 'attackDone', destroyed, defAtk, dealt, curse: !!(destroyed && def.card.onDestroyedByUnit && !m.ig) });
      if (!destroyed) lifestealHeal('own', def, defAtk);
    }
  }
  // こちらのアタック(攻撃する側)。相手のチェーン・ライフ/ユニットへの結果を待って、反撃のダメージを受ける
  async function pvpAttack(el, entry, target, ig) {
    const run = runId;
    const zone = field.attack.includes(entry) ? 'attack' : 'standby';
    const isLife = target.id === 'oppLifePanel';
    let tz = null, ti = null;
    if (!isLife) { tz = target.parentElement.id === 'oppAttack' ? 'attack' : 'standby'; ti = Array.from(target.parentElement.children).indexOf(target); }
    pvpSend({ t: 'attack', ig: ig ? 1 : 0, k: isLife ? 'life' : 'unit', fz: zone, fi: field[zone].indexOf(entry), tz, ti, name: entry.card.name, atk: entryAtk(entry), dbl: !!entry.card.doubleVsDamaged, eDmg: (entry.damage || 0) > 0, hit: entryHit(entry) });
    const go = await pvpWait(x => x.t === 'attackGo');
    if (run !== runId) return;
    if (go.negate) {   // 相手のチェーンで、アタックが無効化された(ユニットはレストになる)
      entry.rested = true; el.classList.add('rested'); renderField();
      flashNote('相手のチェーンで、アタックが無効化されました');
      pvpSend({ t: 'attackHit', cancel: true });
      await pvpWait(x => x.t === 'attackDone');
      return;
    }
    if (!field[zone].includes(entry) || entry.rested) { pvpSend({ t: 'attackHit', cancel: true }); await pvpWait(x => x.t === 'attackDone'); return; }   // チェーンでアタックが止まった
    // 相手のチェーンなどで盤面が描き直されることがあるので、カードの要素は探し直す
    el = fieldEl('own', entry) || el;
    if (!isLife) target = document.getElementById(tz === 'attack' ? 'oppAttack' : 'oppStandby').children[ti] || target;
    await lunge(el, target);
    if (run !== runId) return;
    entry.rested = true; el.classList.add('rested'); renderField();
    pvpSend({ t: 'attackHit' });
    const done = await pvpWait(x => x.t === 'attackDone');
    if (run !== runId || done.cancel) return;
    if (!isLife) {
      lifestealHeal('own', entry, done.dealt || 0);   // 与えたダメージ分、回復する
      if (done.destroyed) {
        flashNote('受けたユニットを破壊しました'); if (animaHome && ether < ETHER_MAX) { ether++; renderEther(ether - 1); }
        if (done.curse && field[zone].includes(entry)) { flashNote('呪縛の怨霊の効果で、' + entry.card.name + ' もみちづれになりました'); await sleep(500); await destroyUnit('own', entry); }
      }
      else if (done.defAtk > 0 && field[zone].includes(entry)) {
        if (await dealDamage('own', entry, done.defAtk)) {
          flashNote('反撃を受けて、攻撃したユニットが破壊されました');
          if (entry.card.onDestroyedByUnit) pvpSend({ t: 'cmd', n: 'destroyUnit', zone: tz, index: ti });   // 呪縛が反撃で破壊された: 相手のユニットも、みちづれ
        }
      }
    }
  }

  async function startGame(opts) {
    clearShattered();
    const tut = !!(opts && opts.tutorial === true);
    cpuGame = (opts && opts.cpu) || null;
    if (!(opts && opts.pvp)) pvpClose();   // 対人バトルから、ほかのバトルへ移るときは、通信を閉じる
    if (busy) return;
    const run = ++runId;
    const S = async (p) => { const v = await p; if (run !== runId) throw CANCEL; return v; };
    busy = true;
    gameActive = true; matchOver = false;
    hideOverlay();
    TUT.on = tut; TUT.allow = new Set(); TUT.zoneOnly = null; TUT.gate = tut ? new Promise(r => { TUT.open = r; }) : null; screen.classList.toggle('tutorial-mode', tut); if (!tut) tutStop();
    let iAmFirst = tut ? true : Math.random() < 0.5;   // コインを投げる前に、先攻/後攻はもう決まっている
    if (pvp) {   // 対人: お互いの編成を教え合い、先攻/後攻はホストが決める
      try {
        showWait('相手を待っています…');
        pvp.net.send({ t: 'hello', ids: pvp.myIds, name: pvp.myName });
        const hello = await Promise.race([S(pvpWait(x => x.t === 'hello')), new Promise(r => setTimeout(() => r(null), 30000))]);
        if (!hello) { hideOverlay(); await showBanner('相手が応答しませんでした', 1800); busy = false; closeBattle(); return; }
        pvp.oppIds = hello.ids; if (hello.name) pvp.oppName = hello.name;
        if (pvp.host) { iAmFirst = Math.random() < 0.5; pvp.net.send({ t: 'first', hostFirst: iAmFirst }); }
        else { const f = await S(pvpWait(x => x.t === 'first')); iAmFirst = !f.hostFirst; }
        hideOverlay();
      } catch (e) { if (e !== CANCEL) throw e; return; }
    }

    // 盤面を空にして、お互いのアニマを裏向きで置く
    handCards = [];
    field.attack = new Array(ATTACK_SLOTS).fill(null);
    field.standby = new Array(STANDBY_SLOTS).fill(null);
    manaCards = [];
    closeGrave();
    renderHand(); renderField(); renderMana();
    renderLife(0, 'bfLife', 'bfLifeCount');
    renderPile(document.getElementById('bfGravePile'), 0);
    document.getElementById('bfGrave').textContent = 0;
    renderAnima(true);
    animaHome = true;
    ether = 0; oppEther = 0; oppAnimaHome = true; etherCards = []; renderEther(); turn.started = false; turn.my = false; turn.phase = null; turn.drew = false; turn.noDraw = false; turn.placed = false; turn.moved = false; turn.supportUsed = false;
    oppLifeN = 0; ownLife = []; oppLife = []; ownGrave = []; oppGrave = [];
    chainSet = null; oppChainSet = null; renderChain();
    oppHandCards = []; oppMana = [];
    oppField.attack = new Array(ATTACK_SLOTS).fill(null);
    oppField.standby = new Array(STANDBY_SLOTS).fill(null);
    renderLife(0, 'oppLife', null);
    renderManaZone(document.getElementById('oppMana'), [], false);
    makeSlots(document.getElementById('oppAttack'), ATTACK_SLOTS);
    makeSlots(document.getElementById('oppStandby'), STANDBY_SLOTS);
    renderPile(document.getElementById('oppGravePile'), 0);
    renderPile(document.getElementById('oppDeckPile'), OPP_PILE_LOOK);
    renderOppHand(0);
    fillAnimaSlot(document.getElementById('oppAnima'), animaOf(1), true);
    myAnimaCard = null; oppAnimaCard = null;
    ownDeck = tut ? buildTutorialDeck(true) : buildTestDeck();
    oppDeck = tut ? buildTutorialDeck(false) : buildTestDeck();
    if (pvp) {
      const mine = deckFromIds(pvp.myIds), theirs = deckFromIds(pvp.oppIds);
      ownDeck = mine.deck; myAnimaCard = mine.anima;
      oppDeck = []; oppAnimaCard = theirs.anima;
      fillAnimaSlot(document.getElementById('oppAnima'), animaOf(1), true);
    } else if (cpuGame) {
      const mine = deckFromIds(cpuGame.myIds), theirs = deckFromIds(cpuGame.oppIds);
      ownDeck = mine.deck; myAnimaCard = mine.anima;
      oppDeck = theirs.deck; oppAnimaCard = theirs.anima;
      fillAnimaSlot(document.getElementById('oppAnima'), animaOf(1), true);
    }
    if (pvp) { pvp.fkey = pvp.mkey = null; if (pvp.lastSnap) applyOppSnap(pvp.lastSnap); }   // 手続きの途中で届いていた相手の盤面は、リセットのあとで、もう一度反映する
    deckCount = ownDeck.length;
    updateDeck();
    updateDevButtons();

    const drawOwn = async (n) => {
      for (let i = 0; i < n; i++) {
        await S(drawCardAnim(ownDeck.shift(), 520));
        await S(sleep(50));
      }
    };
    const setupOwn = async () => {
      await S(shuffleAnim('bfDeckPile', 1));
      if (!tut) ownDeck = shuffled(ownDeck);
      for (let i = 1; i <= LIFE_COUNT; i++) {          // 山札の上からライフへ10枚
        ownLife.push(ownDeck.shift()); deckCount--; updateDeck();
        renderLife(i, 'bfLife', 'bfLifeCount');
        await S(sleep(110));
      }
      { const mi = Math.max(0, ownDeck.findIndex(manaOk)); manaCards.push({ card: ownDeck.splice(mi, 1)[0], tapped: false }); }   // マナへ1枚(エーススペックは置かない)
      deckCount--; updateDeck(); renderMana();
      await S(sleep(350));
      await drawOwn(5);                                 // 手札へ5枚
    };
    const flowOwn = async () => {
      await setupOwn();
      await S(sleep(300));
      if (!tut && await S(askMulligan())) {                     // 引き直すのは1度だけ
        ownDeck = ownDeck.concat(handCards);
        deckCount += handCards.length;
        handCards = [];
        renderHand(); updateDeck();
        await S(sleep(250));
        await S(shuffleAnim('bfDeckPile', 1));
        ownDeck = shuffled(ownDeck);
        await drawOwn(5);
      }
      if (pvp) pvpSend({ t: 'ready' });
      showWait('相手の準備を待っています…');
    };

    oppHandN = 0;
    const drawOpp = async (n) => {
      for (let i = 0; i < n; i++) { oppHandCards.push(oppDeck.shift()); oppHandN = oppHandCards.length; renderOppHand(oppHandN); await S(sleep(570)); }
    };
    const flowOpp = async () => {
      if (pvp) { await S(pvpWait(x => x.t === 'ready')); return; }   // 対人: 相手の準備は、相手の画面で進む(盤面の写しが届く)
      await S(shuffleAnim('oppDeckPile', -1));
      if (!tut) oppDeck = shuffled(oppDeck);
      for (let i = 1; i <= LIFE_COUNT; i++) { oppLife.push(oppDeck.shift()); oppLifeN = i; renderLife(i, 'oppLife', null); await S(sleep(110)); }
      { const mi = Math.max(0, oppDeck.findIndex(manaOk)); oppMana = [{ card: oppDeck.splice(mi, 1)[0], tapped: false, locked: false }]; }
      renderOppMana();
      await S(sleep(350));
      await drawOpp(5);
      await S(sleep(tut ? 600 : 1800 + Math.random() * 3000));      // 相手が手札を見て考えている間
      if (!tut && Math.random() < 0.3) {                        // 相手も、引き直すことがある
        oppDeck = oppDeck.concat(oppHandCards); oppHandCards = []; oppHandN = 0; renderOppHand(0);
        await S(sleep(250));
        await S(shuffleAnim('oppDeckPile', -1));
        oppDeck = shuffled(oppDeck);
        await drawOpp(5);
      }
    };

    try {
      await Promise.all([flowOwn(), flowOpp()]);        // お互いの準備が終わるのを待つ
      hideOverlay();
      await S(sleep(400));
      await S(tossCoin(iAmFirst));
      await S(showBanner(iAmFirst ? 'あなたは先攻です' : 'あなたは後攻です', 1800));
      await S(showBanner('対戦開始!', 1300, true));
      await S(Promise.all([
        revealAnima(document.getElementById('bfAnima'), animaOf(0)),
        revealAnima(document.getElementById('oppAnima'), animaOf(1))
      ]));
      if (pvp) { pvp.revealed = true; pvp.lastAh = 1; }
    } catch (e) {
      if (e !== CANCEL) throw e;
      return;                                           // 途中で画面を閉じた/やり直した
    }
    busy = false;
    updateDevButtons();
    if (tut) tutorialScript(S, run).catch(() => null);
    try {
      await turnLoop(S, iAmFirst);
    } catch (e) {
      if (e !== CANCEL) throw e;
    }
  }

  // ===== ターンの流れ: スタンド → メイン → アタック → エンド =====
  // いま作ってあるのはスタンドフェイズだけ。メイン以降は、フェイズを進めるだけの状態
  function renderEther(poppedIndex, oppPoppedIndex) {
    pvpTouch();
    [['bfEther', ether, false], ['oppEther', oppEther, true]].forEach(([id, lit, opp]) => {
      const box = document.getElementById(id);
      box.textContent = '';
      if ((!opp && !animaHome) || (opp && (cpuGame || pvp) && !oppAnimaHome)) return;   // アニマがアニマゾーンにいないあいだは、エーテルは消えて、溜まらない
      // 縦型のゲージ。5つの区切りが、溜まるごとに1つずつ点く(自分は下から、相手は相手から見て下から=画面の上から)
      for (let i = 0; i < ETHER_MAX; i++) {
        const seg = document.createElement('span');
        seg.className = 'bf-ether-seg' + (i < lit ? ' lit' : '') + (i === (opp ? oppPoppedIndex : poppedIndex) ? ' pop' : '');
        seg.style.setProperty('--c', ETHER_COLORS[i]);
        box.appendChild(seg);
      }
    });
  }
  // ===== アニマ・オリジン =====
  // 相手のユニットを1枚破壊するたびにエーテルが1つ溜まる(マナからの充填も使える)。5つ溜まると、メインフェイズにアニマを場に召喚できる。
  // 召喚のとき「アニマとして」か「オリジンとして(エーススペックが場にいるときだけ)」を選ぶ。
  // 場のアニマは、エーススペックが場にいるとき、メインフェイズにクリックしてオリジン化し、エースの下に装備させられる。
  const canSummonAnima = () => !busy && animaHome && ether >= ETHER_MAX && (!gameActive || (turn.my && turn.phase === 'main')) && tutOk('anima');
  const aceOnField = () => ['attack', 'standby'].map(z => field[z].find(e => e && getCardType(e.card) === 'ace')).find(Boolean) || null;
  const originOf = (anima) => Object.assign({}, anima, { atkBonus: (anima.back && anima.back.atkBonus) || 0, hitBonus: (anima.back && anima.back.hitBonus) || 0, text: (anima.back && anima.back.text) || '', name: (anima.back && anima.back.name) || anima.name + '(オリジン)', isOrigin: true, baseAnima: anima });
  // オリジンの武器種が、エーススペックの装備できる武器種と合うか(どちらかが未設定なら制限なし)
  const originFits = (aceCard, anima) => { const need = anima.back && anima.back.weaponType, have = aceCard.weaponType; return !need || !have || need === have; };
  let animaDragReady = false;
  function refreshOwnAnima() {
    renderEther();
    const zone = document.getElementById('bfAnima');
    fillAnimaSlot(zone, animaHome ? animaOf(0) : null, false);
    if (animaDragReady) return;
    animaDragReady = true;
    // アニマ枠のアニマを、空いている枠へドラッグして離すと「アニマ」として登場。エーススペックの上に重ねて離すと、裏向きになって「オリジン」として下に装備される
    const panel = document.getElementById('bfAnimaPanel');
    setupPointerDrag(zone, {
      ghostParent: document.getElementById('battleStage'),
      targetAt: (under) => {
        if (!canSummonAnima()) return null;
        const empty = under.closest('#bfAttack .bf-slot:not(.filled), #bfStandby .bf-slot:not(.filled)');
        if (empty) return empty;
        const slot = under.closest('#bfAttack .bf-slot.filled, #bfStandby .bf-slot.filled');
        const e = slot && field[slot.dataset.zone][Number(slot.dataset.index)];
        return e && getCardType(e.card) === 'ace' && originFits(e.card, animaOf(0)) ? slot : null;
      },
      onStart: () => { if (canSummonAnima()) screen.classList.add('bf-dropping'); },
      onEnd: () => screen.classList.remove('bf-dropping'),
      onHover: (next, prev) => { if (prev) prev.classList.remove('drop-target'); if (next) next.classList.add('drop-target'); },
      onDrop: (target) => { target.classList.remove('drop-target'); summonAnima(target); }
    });
  }
  function resetEther() { ether = 0; etherCards = []; renderEther(); }
  async function summonAnima(target) {
    if (!canSummonAnima()) return;
    const anima = animaOf(0);
    const zone = target.dataset.zone, index = Number(target.dataset.index);
    if (target.classList.contains('filled') && !originFits(field[zone][index].card, anima)) { flashNote('このオリジンは、' + field[zone][index].card.name + ' には装備できません'); return; }
    busy = true; updateDevButtons();
    if (target.classList.contains('filled')) {
      // オリジンとして: アニマが裏向きになって、エーススペックの下に入る
      const ace = field[zone][index];
      await flipUnder(anima);
      ace.under = (ace.under || []).concat([originOf(anima)]);
      animaHome = false; resetEther(); refreshOwnAnima(); renderField({ zone, index, noEntrance: true });
      await slideWeaponUnder(zone, index, anima, ace.under.length + (ace.weapons || []).length, true);
      busy = false; updateDevButtons();
      flashNote(ace.card.name + ' にオリジンとして装備しました');
      return;
    }
    await aceCutin(anima, 'ANIMA');
    field[zone][index] = { card: anima, rested: false, sick: newSick(anima) };
    animaHome = false; resetEther(); refreshOwnAnima();
    renderField({ zone, index, ace: true });
    busy = false; updateDevButtons();
    flashNote(anima.name + ' を召喚しました');
  }
  // オリジンになる演出: アニマ・エーススペックと同じ大きなカットインのあと、裏向きのカードが横からエーススペックの下へ入る(入る動きは slideWeaponUnder)
  async function flipUnder(anima) {
    const b = anima.back || {};
    await aceCutin({ number: anima.number, name: b.name || anima.name, text: b.text || '' }, 'ORIGIN');
  }
  // 場のアニマをメインフェイズにドラッグして、場のエーススペックに繋ぐと、オリジン化して下に装備される(アニマからの召喚と同じ、裏向きになる演出)
  const canOrigin = (entry) => getCardType(entry.card) === 'anima' && canSummon() && !busy && !moving && !attacking && !!aceOnField();
  const aceSlotAt = (under, anima) => {
    const slot = under.closest('#bfAttack .bf-slot.filled, #bfStandby .bf-slot.filled');
    const e = slot && field[slot.dataset.zone][Number(slot.dataset.index)];
    return e && getCardType(e.card) === 'ace' && (!anima || originFits(e.card, anima)) ? slot : null;
  };
  async function originize(entry, slot) {
    const ace = field[slot.dataset.zone][Number(slot.dataset.index)];
    const loc = locate('own', entry);
    if (!ace || !loc || !canOrigin(entry) || !originFits(ace.card, entry.card)) return;
    busy = true; updateDevButtons();
    field[loc.zone][loc.index] = null;
    (entry.weapons || []).forEach(w => cardToGrave('own', w));
    (entry.under || []).forEach(w => cardToGrave('own', w));
    renderField();
    const aceSlot = document.querySelector((slot.dataset.zone === 'attack' ? '#bfAttack' : '#bfStandby') + ' .bf-slot[data-index="' + slot.dataset.index + '"]');
    await flipUnder(entry.card);
    ace.under = (ace.under || []).concat([originOf(entry.card)]);
    renderField({ zone: slot.dataset.zone, index: Number(slot.dataset.index), noEntrance: true });
    await slideWeaponUnder(slot.dataset.zone, Number(slot.dataset.index), entry.card, ace.under.length + (ace.weapons || []).length, true);
    busy = false; updateDevButtons();
    flashNote(ace.card.name + ' にオリジンを装備しました');
  }
  function chargeEther(mana) {
    if (!canEther() || !manaCards.includes(mana)) return;
    manaCards = manaCards.filter(m => m !== mana);
    etherCards.push(mana.card);
    ether++;
    renderMana();
    renderEther(ether - 1);
    updateDevButtons();
  }
  function placeMana(card) {
    if (!canPlaceMana(card) || !handCards.includes(card)) return;
    handCards = handCards.filter(c => c !== card);
    manaCards.push({ card, tapped: false });         // スタンド状態で置く
    if (gameActive) turn.placed = true;
    draggedFrom.cardId = null; draggedFrom.card = null;
    renderHand();
    renderMana();
    const last = document.querySelector('#bfMana .bf-mana-card:last-child');
    if (last) last.classList.add('pop');
    updateDevButtons();
    tutEvent('mana');
  }

  // メインフェイズ: マナをタップするとレスト(コストにするぶん)。まだ確定ではなく、使う前ならもう一度タップでスタンドに戻せる
  function tapMana(mana) {
    if (!canTapMana()) { openCardZoom(mana.card, { reveal: true, noFlip: true }); return; }
    if (mana.locked || mana.cursed) { if (mana.cursed) flashNote('呪縛の怨霊の効果で、このマナは使えません'); return; }
    flash = null;
    mana.tapped = !mana.tapped;
    renderMana();
    updatePhaseUI();
    tutEvent('tap');
  }
  let flash = null;
  let flashTimer = null;
  function flashNote(text) {
    flash = text;
    updatePhaseUI();
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { flash = null; updatePhaseUI(); }, 2800);
  }

  // ===== アタックフェイズ =====
  // 自分のスタンド状態のユニットを、相手のライフゾーン(ライフがヒットの数だけ減る)か相手のユニットへドラッグしてアタックする。
  // アタックしたユニットはレスト(横向き)になる
  let attacking = false;
  function setupAttackDrag(el, entry) {
    const lifePanel = document.getElementById('oppLifePanel');
    // カードは持ち上げず、カードからドラッグしている位置まで、放物線を描く攻撃線が伸びる。
    // 攻撃線の先を攻撃先に合わせて離すと、アタックが成立する
    const aim = document.getElementById('bfAim');
    const aimPath = document.getElementById('bfAimPath');
    let aiming = false;
    let overTarget = false;
    const drawAim = (event) => {
      if (!aiming) return;
      const sr = document.getElementById('battleStage').getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const x0 = r.left + r.width / 2 - sr.left, y0 = r.top + r.height / 2 - sr.top;
      const x1 = event.clientX - sr.left, y1 = event.clientY - sr.top;
      const lift = Math.min(Math.hypot(x1 - x0, y1 - y0) * 0.35, 160);   // 真ん中を持ち上げて、弧にする
      aimPath.setAttribute('d', 'M' + x0 + ',' + y0 + ' Q' + ((x0 + x1) / 2) + ',' + (Math.min(y0, y1) - lift) + ' ' + x1 + ',' + y1);
    };
    setupPointerDrag(el, {
      noGhost: true,
      targetAt: (under, x, y) => {
        if (canOrigin(entry)) { const a = aceSlotAt(under, entry.card); if (a) return a; }   // エーススペックの上なら、アタックより先に「オリジン化」を優先(テストプレイでは、アタックラインのアニマもアタックできるため)
        if (canAttack(entry)) { const t = under.closest('#oppLifePanel') || under.closest('.battle-opp .bf-slot.filled') || oppCardAt(x, y); return t && attackAllowed(t, entry) ? t : null; }
        if (canMove()) { const slot = under.closest('#bfAttack .bf-slot, #bfStandby .bf-slot'); return slot && slot.dataset.zone !== zoneOf(entry) ? slot : null; }
        if (canOrigin(entry)) return aceSlotAt(under, entry.card);
        return null;
      },
      onStart: () => {
        if (!canAttack(entry) && !canMove() && !canOrigin(entry)) return;
        if (canAttack(entry) && (tauntsOf('opp').length || lineHas('opp', 'effect_guard'))) flashNote(tauntsOf('opp').length ? '相手の挑発のため、挑発のユニットしか攻撃できません' : '相手の守護のため、ライフにアタックできません');
        if (canAttack(entry) && !hasKw(entry.card, 'effect_snipe') && oppField.standby.some(Boolean)) flashNote('狙撃を持たないユニットは、相手のスタンバイラインのユニットを攻撃できません');
        aiming = true;
        aim.classList.remove('hidden');
        aim.classList.remove('on-target');
        if (canAttack(entry)) lifePanel.classList.add('attack-ready');
      },
      onMove: drawAim,
      onEnd: () => {
        aiming = false;
        aim.classList.add('hidden');
        lifePanel.classList.remove('attack-ready');
      },
      onHover: (next, prev) => {
        if (prev) prev.classList.remove('drop-target');
        if (next) next.classList.add('drop-target');
        aim.classList.toggle('on-target', !!next);   // 攻撃先に合っているあいだは、線の色が変わる
      },
      onDrop: (target) => {
        target.classList.remove('drop-target');
        if (canOrigin(entry) && aceSlotAt(target, entry.card) === target) originize(entry, target);
        else if (canAttack(entry)) doAttack(el, entry, target);
        else if (canMove()) moveField(zoneOf(entry), field[zoneOf(entry)].indexOf(entry), target.dataset.zone, Number(target.dataset.index));
        else if (canOrigin(entry)) originize(entry, target);
      }
    });
  }
  // 相手のカードの上にいるかを、位置から調べる。相手の盤面は上下逆さまに傾けてあるため、ブラウザの判定(elementFromPoint)が
  // カードではなく盤面を返してしまうことがあり、そのままだとアタックの対象にならない
  function oppCardAt(x, y) {
    const hit = Array.from(document.querySelectorAll('#oppAttack .bf-slot.filled, #oppStandby .bf-slot.filled')).filter(el => {
      const r = el.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    });
    return hit[0] || null;
  }
  // 相手の挑発・守護による制限: 挑発がいれば、挑発のユニット以外は攻撃対象にできない。守護がいれば、ライフにアタックできない
  function attackAllowed(targetEl, attacker) {
    const taunts = tauntsOf('opp');
    if (targetEl.id === 'oppLifePanel') return !taunts.length && !lineHas('opp', 'effect_guard');
    const box = targetEl.parentElement;
    if (box.id === 'oppStandby' && !(attacker && hasKw(attacker.card, 'effect_snipe'))) return false;   // 狙撃を持たないユニットは、スタンバイラインの相手ユニットを攻撃できない
    if (!taunts.length) return true;
    const e = oppField[box.id === 'oppAttack' ? 'attack' : 'standby'][Array.from(box.children).indexOf(targetEl)];
    return !!e && taunts.includes(e);
  }
  const zoneOf = (entry) => field.attack.includes(entry) ? 'attack' : 'standby';
  // スタンドフェイズに、場のカード1枚だけ、アタックライン⇔スタンバイラインを移動できる。移動先にカードがあれば入れ替える。
  // 動くカードは少し浮いて、元の場所から移動先へ動き、召喚と同じように降りて着く(入れ替えは同時に動く)
  // ライン移動の演出(自分・相手どちらにも使う): 移動前の場所から浮かび上がって、移動先へ動き、降りて着く
  const lineBox = (side, z) => document.getElementById((side === 'opp' ? 'opp' : 'bf') + (z === 'attack' ? 'Attack' : 'Standby'));
  const lineCenter = (side, z, i) => { const r = lineBox(side, z).children[i].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  function flyLine(side, z, i, from) {
    const el = lineBox(side, z).children[i];
    if (!el) return Promise.resolve();
    const to = lineCenter(side, z, i);
    const sign = getComputedStyle(el).rotate !== 'none' ? -1 : 1;   // 相手側は180度回してあるので、移動の向きが逆になる
    const dx = (from.x - to.x) * sign, dy = ((from.y - to.y) / 0.87) * sign;   // 盤面が傾いているぶんの補正
    const up = -3;
    el.style.position = 'relative'; el.style.zIndex = 40;
    return el.animate([
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1)' },
      { transform: 'translate(' + dx + 'px,calc(' + dy + 'px + ' + (up * sign) + 'cqw)) scale(1.25)', offset: 0.22, easing: 'ease-in-out' },
      { transform: 'translate(0,' + (up * sign) + 'cqw) scale(1.25)', offset: 0.7, easing: 'cubic-bezier(0.3,0.7,0.3,1)' },
      { transform: 'translate(0,0) scale(1)' }
    ], { duration: 650 }).finished.catch(() => null).then(() => { el.style.zIndex = ''; });
  }
  function moveField(fz, fi, tz, ti, force) {   // force: カードの効果による移動(フェイズや1ターン1回の制限を受けない)
    if ((!force && !canMove()) || !field[fz][fi]) return Promise.resolve();
    moving = true; if (!force) turn.moved = true;
    const a0 = lineCenter('own', fz, fi), b0 = lineCenter('own', tz, ti);
    const hadOther = !!field[tz][ti];
    const tmp = field[tz][ti]; field[tz][ti] = field[fz][fi]; field[fz][fi] = tmp || null;
    renderField();
    updatePhaseUI();
    const jobs = [flyLine('own', tz, ti, a0)];
    if (hadOther) jobs.push(flyLine('own', fz, fi, b0));
    return Promise.all(jobs).then(() => { moving = false; updatePhaseUI(); });
  }
  // アタックの演出: カードがその場で浮かび上がって光をため → 相手へレーザーのような光線を撃つ → 当たった所で光がはじける
  async function lunge(el, target) {
    const t = target.getBoundingClientRect();
    // 相手側のカードは rotate で180度回してあるので、transform の移動も向きが逆になる。その分、符号を反転する
    const flip = getComputedStyle(el).rotate !== 'none' ? -1 : 1;
    const fwd = -1.6 * flip;   // 前(相手側)へ少しだけ踏み込む量
    const DURATION = 560;
    const FIRE = 0.25;     // 踏み込みきった瞬間にビームを撃つ
    el.style.position = 'relative';
    el.style.zIndex = 30;
    const fire = setTimeout(() => laserTo(el, target), DURATION * FIRE);
    await el.animate([
      { transform: 'translate(0,0)' },
      { transform: 'translate(0,' + fwd + 'cqw)', offset: FIRE, easing: 'ease-out' },
      { transform: 'translate(0,' + fwd + 'cqw)', offset: 0.6, easing: 'ease-in-out' },
      { transform: 'translate(0,0)' }
    ], { duration: DURATION }).finished.catch(() => null);
    clearTimeout(fire);
    el.style.zIndex = '';
  }
  // レーザー: 撃つカードの中心から相手の中心まで、光の線が一気に伸びて、当たったらはじけて消える
  function laserTo(el, target) {
    const stage = document.getElementById('battleStage');
    const sr = stage.getBoundingClientRect();
    const a = el.getBoundingClientRect();
    const t = target.getBoundingClientRect();
    const x0 = a.left + a.width / 2 - sr.left, y0 = a.top + a.height / 2 - sr.top;
    const x1 = t.left + t.width / 2 - sr.left, y1 = t.top + t.height / 2 - sr.top;
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const angle = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
    const beam = document.createElement('div');
    beam.className = 'bf-laser';
    beam.style.left = x0 + 'px';
    beam.style.top = y0 + 'px';
    beam.style.width = dist + 'px';
    stage.appendChild(beam);
    const base = 'rotate(' + angle + 'deg) translateY(-50%) ';
    beam.animate([
      { transform: base + 'scaleX(0)', opacity: 1 },
      { transform: base + 'scaleX(1)', opacity: 1, offset: 0.4, easing: 'ease-out' },     // 光線が一気に伸びる
      { transform: base + 'scaleX(1) scaleY(0.2)', opacity: 0 }                             // 残像はすぐ消える
    ], { duration: 150 }).finished.catch(() => null).then(() => beam.remove());
    setTimeout(() => burstAt(target, t), 150 * 0.4);   // 光線が届いた瞬間に、当たった所で光がはじける   // 光線が届いた瞬間に、当たった所で光がはじける
  }
  // ぶつかった所の光: 白い芯から金色の光が広がって消える。当たった側も一瞬光る
  function burstAt(target, rect) {
    const stage = document.getElementById('battleStage');
    const sr = stage.getBoundingClientRect();
    const burst = document.createElement('div');
    burst.className = 'bf-burst';
    burst.style.left = (rect.left + rect.width / 2 - sr.left) + 'px';
    burst.style.top = (rect.top + rect.height / 2 - sr.top) + 'px';
    stage.appendChild(burst);
    burst.animate([
      { transform: 'translate(-50%, -50%) scale(0.15)', opacity: 1 },
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 0.95, offset: 0.35 },
      { transform: 'translate(-50%, -50%) scale(1.7)', opacity: 0 }
    ], { duration: 520, easing: 'ease-out' }).finished.catch(() => null).then(() => burst.remove());
    target.animate([
      { filter: 'brightness(1)' }, { filter: 'brightness(2.2)', offset: 0.25 }, { filter: 'brightness(1)' }
    ], { duration: 420 });
  }
  // 狂愛イリス(card.ignoreFoeAbilities): アタックは、常に相手の能力を受けない(チェーン・みちづれなどの、アタックされたときの効果が働かない)
  async function doAttack(el, entry, target, ig) {
    if (!canAttack(entry)) return;
    attacking = true;
    const run = runId;
    if (entry.card.ignoreFoeAbilities) ig = true;
    if (pvp) { try { await pvpAttack(el, entry, target, ig); } finally { attacking = false; updatePhaseUI(); } return; }
    if (gameActive && cpuGame && oppChainSet && !ig) {   // CPUがセットしていたチェーンを、こちらのアタックに合わせて発動する(能力を受けないアタックでは、発動しない)
      attackNegated = false;
      await oppChainReact();
      if (run !== runId) { attacking = false; return; }
      if (attackNegated) {   // アタックの無効化: アタックしたユニットは、アタックしたあとのレスト状態になる
        attackNegated = false;
        entry.rested = true; el.classList.add('rested');
        flashNote('相手のチェーンで、アタックが無効化されました');
        attacking = false; updatePhaseUI();
        return;
      }
    }
    await lunge(el, target);
    if (run !== runId) { attacking = false; return; }
    if (gameActive) { entry.rested = true; el.classList.add('rested'); }
    if (target.id === 'oppLifePanel') {
      await resolveAttackOnOpp(entry, run);
    } else {
      // 相手のユニットへアタック: ブロックはなく、そのままユニット同士の戦闘
      const box = target.parentElement;
      const zone = box.id === 'oppAttack' ? 'attack' : 'standby';
      const defEntry = oppField[zone][Array.from(box.children).indexOf(target)];
      if (defEntry) await resolveCombat({ side: 'own', entry }, { side: 'opp', entry: defEntry }, ig);
    }
    attacking = false;
    updatePhaseUI();
    tutEvent('attack');
  }

  // ===== ライフが減ったとき =====
  // 減ったライフのカードは、トリガーがあるかをチェックする。
  //  ・トリガーがない → 手札に加える
  //  ・トリガーがある → 無償で発動するか、手札に加えるかを選ぶ(発動したカードは墓地へ)
  // いまのカードにトリガーはないので、設定だけ入れてある。トリガーを持つカードは、カードのデータに trigger を付ける
  // (cards.js の CARDS の各カードに trigger: { ... } を書き足す。効果の中身は、これから決める)
  const hasTrigger = (card) => !!card.trigger;

  function askTriggerChoice(card) {
    return new Promise(resolve => {
      const o = overlayEl();
      o.textContent = '';
      const box = document.createElement('div');
      box.className = 'bf-ask';
      box.innerHTML = '<div class="bf-ask-title"></div><div class="bf-ask-note">減ったライフのカードにトリガーがあります。</div><div class="bf-ask-buttons"></div>';
      box.querySelector('.bf-ask-title').textContent = '「' + card.name + '」のトリガー';
      const buttons = box.querySelector('.bf-ask-buttons');
      [['無償で発動する', 'activate'], ['手札に加える', 'hand']].forEach(([label, value]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'menu-btn back';
        btn.textContent = label;
        btn.addEventListener('click', () => { hideOverlay(); resolve(value); });
        buttons.appendChild(btn);
      });
      o.classList.add('low');   // 画面中央のカードに重ならないように、下に出す
      o.appendChild(box);
      o.classList.remove('hidden');
    });
  }
  function cardToHand(side, card) {
    card = baseCardOf(card);
    if (side === 'own') {
      handCards.push(card);
      renderHand();
      const last = document.getElementById('bfHand').lastElementChild;
      if (last) last.classList.add('arrive');
    } else {
      oppHandCards.push(card);
      oppHandN = oppHandCards.length;
      renderOppHand(oppHandN);
    }
    updateDevButtons();
  }
  function cardToGrave(side, card) {
    card = baseCardOf(card);   // 能力を引き継いだユニットも、墓地には元のカードとして置く
    if (side === 'own') {
      ownGrave.push(card);
      pvpTouch();
      renderPile(document.getElementById('bfGravePile'), ownGrave.length, card);
      document.getElementById('bfGrave').textContent = ownGrave.length;
    } else {
      oppGrave.push(card);
      renderPile(document.getElementById('oppGravePile'), OPP_PILE_LOOK, card);   // 相手の墓地の枚数は見せない
    }
    graveBuffRefresh();
  }
  // side のライフを hit 枚ぶん減らし、減ったカードを順に処理する
  async function damageLife(side, hit, run) {
    const life = side === 'own' ? ownLife : oppLife;
    const boxId = side === 'own' ? 'bfLife' : 'oppLife';
    const n = Math.min(hit, life.length);
    if (n <= 0) return;
    const els = Array.from(document.querySelectorAll('#' + boxId + ' .bf-life-card')).slice(life.length - n);
    await Promise.all(els.map(c => c.animate([
      { transform: getComputedStyle(c).transform, opacity: 1, filter: 'brightness(1.8)' },
      { transform: 'translateY(' + (side === 'own' ? -2 : 2) + 'cqw) scale(1.3)', opacity: 0, filter: 'brightness(2.5)' }
    ], { duration: 500, fill: 'forwards' }).finished.catch(() => null)));
    if (run !== undefined && run !== runId) return;
    const lost = life.splice(life.length - n, n);
    if (side === 'own') renderLife(life.length, 'bfLife', 'bfLifeCount');
    else { oppLifeN = life.length; renderLife(life.length, 'oppLife', null); }
    for (const card of lost) {
      // 自分のライフは、めくれたカードをいったん画面中央に見せる。トリガーがあれば、そのまま選ぶ(発動するか、手札に加えるか)
      if (side === 'own') {
        const picked = await castVisual(card, '', hasTrigger(card) ? () => askTriggerChoice(card) : null);
        if (run !== undefined && run !== runId) return;
        if (!hasTrigger(card)) { cardToHand(side, card); continue; }
        var choice = picked;
      } else {
        if (!hasTrigger(card)) { cardToHand(side, card); continue; }
        var choice = Math.random() < 0.5 ? 'activate' : 'hand';   // 相手は(まだ操作できないので)自動で選ぶ
      }
      if (run !== undefined && run !== runId) return;
      if (choice === 'activate') {
        cardToGrave(side, card);
        if (pvp && side === 'own') pvpSend({ t: 'cue', k: 'banner', text: '相手がトリガー発動: ' + card.name });
        await showBanner((side === 'own' ? '' : '相手が') + 'トリガー発動: ' + card.name, 1400);
        if (run !== undefined && run !== runId) return;
        await castEffect(side, card, sleep);   // 手札から発動したときと同じ効果
      } else {
        cardToHand(side, card);
      }
    }
    flashNote(side === 'own' ? 'ライフが' + n + '減りました' : 'ライフに' + n + 'ヒット! 相手のライフ ' + life.length);
  }
  // 傾けた盤面では、カードの上を押しても、押した先が盤面(.bf-board)になってしまうことがある。
  // その場合は、実際にカードがある位置を調べて、そのカードを押したことにする
  document.getElementById('battleStage').addEventListener('pointerdown', (event) => {
    if (!event.isTrusted) return;
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const card = hit && hit.closest('#bfAttack .bf-slot.filled, #bfStandby .bf-slot.filled, #bfHand .bf-hand-card');   // 手札も、浮き上がる動きのせいで同じことが起こる
    if (card && !card.contains(event.target)) card.dispatchEvent(new PointerEvent('pointerdown', event));
  }, true);
  window.battleDev = { damageLife: (side, hit) => damageLife(side, hit), slide: (z, i, c, n) => slideWeaponUnder(z, i, c, n) };   // (テスト用。あとで消す)

  // ===== ブロックと戦闘、勝敗 =====
  // ・ライフにアタックされたとき、スタンド状態のユニットが残っていれば「ライフで受ける」か「ユニットでブロック」を選べる。
  //   ブロックしたユニットはレストになり、アタックしたユニットと戦闘する
  // ・ライフが0のとき、ライフへのアタックは直接攻撃になる。直接攻撃が通ったら負け
  // ・戦闘: 攻撃側のATKが高い→受ける側を破壊 / 同じ→どちらも破壊 / 低い→攻撃側が破壊(破壊されたカードは墓地へ)
  const fieldBoxId = (side, zone) => (side === 'own' ? (zone === 'attack' ? 'bfAttack' : 'bfStandby') : (zone === 'attack' ? 'oppAttack' : 'oppStandby'));
  const fieldOf = (side) => (side === 'own' ? field : oppField);
  function locate(side, entry) {
    for (const zone of ['attack', 'standby']) {
      const index = fieldOf(side)[zone].indexOf(entry);
      if (index >= 0) return { zone, index };
    }
    return null;
  }
  function fieldEl(side, entry) {
    const loc = locate(side, entry);
    return loc ? document.getElementById(fieldBoxId(side, loc.zone)).children[loc.index] : null;
  }
  const standingUnits = (side) => ['attack', 'standby'].flatMap(z => fieldOf(side)[z]).filter(e => e && !e.rested && !e.cursed);   // cursed: 呪縛で使用不可(アタック・ブロック・移動ができない)
  function setRested(side, entry) {
    entry.rested = true;
    const el = fieldEl(side, entry);
    if (el) el.classList.add('rested');
  }
  // 破壊されたエーススペックは手札に戻り、鎖の封印がかかる。自分がエンドフェイズを3回宣言すると解ける。
  // 封印中は場に出せず、手札を戻したり破壊したりする能力の干渉も受けない(そういう能力を作るときは card.sealed > 0 のカードを対象にしないこと)
  const SEAL_TURNS = 3;
  function sealAce(card) {
    const c = Object.assign({}, card, { sealed: SEAL_TURNS, sealAnim: true });
    cardToHand('own', c);
  }
  function tickSeals() {
    let freed = null;
    handCards.forEach(c => { if (c.sealed > 0) { c.sealed--; if (c.sealed === 0) freed = c; } });
    renderHand();
    if (freed) flashNote(freed.name + ' の封印が解けました');
  }
  // 墓地からカードを取り除く(枚数の表示も更新する)
  // 墓地の枚数が変わったら、墓地の枚数でATK・HPが変わるユニット(冥灯の墓守)の表示を描き直す。HPが0以下になったら破壊する
  function graveBuffRefresh() {
    ['own', 'opp'].forEach(sd => {
      const us = ['attack', 'standby'].flatMap(z => fieldOf(sd)[z]).filter(e => e && e.card.graveRacePer);
      if (!us.length) return;
      if (sd === 'own') renderField(); else renderOppField();
      us.filter(e => entryHp(e) <= 0).forEach(e => destroyUnit(sd, e));
    });
  }
  function removeFromGrave(side, card) {
    if (side === 'own') {
      const i = ownGrave.indexOf(card); if (i >= 0) ownGrave.splice(i, 1);
      renderPile(document.getElementById('bfGravePile'), ownGrave.length, ownGrave[ownGrave.length - 1]);
      document.getElementById('bfGrave').textContent = ownGrave.length;
    } else {
      const i = oppGrave.indexOf(card); if (i >= 0) oppGrave.splice(i, 1);
    }
    graveBuffRefresh();
  }
  // 墓地から1枚を選んで、レスト状態でマナゾーンに置く(魔力回収の護符)。発動したカード自身は選べない。
  // 相手のCPUはサポートを発動しないので、いまは自分の側だけ
  async function graveToMana(side, card, dest) {   // dest: 'mana'(既定: レストでマナゾーンへ) / 'hand'(手札へ)
    const toHand = dest === 'hand';
    if (toHand && (side === 'own' ? handCards.length >= MAX_HAND : oppHandCards.length >= MAX_HAND)) { flashNote(card.name + ' の効果: 手札がいっぱいで加えられません'); return; }
    if (side !== 'own') {   // CPU: 墓地でいちばん価値の高い1枚を、マナゾーンへ(こちらからは、裏向きのカードが飛んで選ぶのが見える)
      const l = oppGrave.filter(c => c !== card);
      if (!l.length) return;
      const best = l.slice().sort((a, b) => cpuValue(b) - cpuValue(a))[0];
      flashNote('相手の' + card.name + ' の効果: 墓地を見ています');
      const shown = await centerDraw(l, pileTopRect('oppGravePile'), null, { faceDown: true });
      const pickedS = shown.find(x => x.card === best);
      await oppPickAnim(pickedS);
      removeFromGrave('opp', best);
      if (toHand) { cardToHand('opp', best); await centerToSlot(pickedS, document.getElementById('oppHand').getBoundingClientRect(), false, true); }
      else {
      sendToMana('opp', best);
      const el = [...document.querySelectorAll('#oppMana .bf-mana-card')].pop();
      if (el) el.style.visibility = 'hidden';
      await centerToSlot(pickedS, (el || document.getElementById('oppMana')).getBoundingClientRect(), false, true);
      if (el) el.style.visibility = '';
      }
      await centerGatherTo(shown.filter(x => x !== pickedS), pileTopRect('oppGravePile'), true);
      renderPile(document.getElementById('oppGravePile'), OPP_PILE_LOOK, oppGrave[oppGrave.length - 1]);
      return;
    }
    const run = runId;
    const list = ownGrave.filter(c => c !== card);   // 発動したカード自身は、墓地に残したまま(選べない)
    if (!list.length) { flashNote(card.name + ' の効果: 墓地にカードがありません'); return; }
    // ① 墓地のカードを、ぜんぶ画面の中央に表向きで出す(墓地の山は、そのぶん減って見える)
    const graveLeft = ownGrave.length - list.length;
    const showGrave = (n, top) => { renderPile(document.getElementById('bfGravePile'), n, top); document.getElementById('bfGrave').textContent = n; };
    const startRect = graveTopRect();
    const graveBase = ownGrave.filter(c => !list.includes(c)).pop();
    showGrave(graveLeft, graveBase);
    const shown = await centerDraw(list, startRect);
    if (run !== runId) return;
    // ② 1枚を選ぶ(選ばないこともできる)
    const picked = await centerPick(shown, { title: '「' + card.name + '」: 墓地から1枚を選んでください', note: (toHand ? '手札に加えます。' : 'レスト状態でマナゾーンに置かれます。') + '残りのカードは、1つの山にまとめて墓地へ戻ります。', cancelLabel: toHand ? '加えない' : '置かない' });
    if (run !== runId) return;
    // ③ 選んだ1枚はマナゾーンへ。残りは、1つの山にまとめて墓地へ戻す
    const rest = shown.filter(x => x !== picked);
    if (picked) {
      removeFromGrave('own', picked.card);
      showGrave(graveLeft, graveBase);   // 戻る演出が墓地に着くまで、墓地の山は元のまま(残りのカードはまだ飛んでいる)
      if (toHand) {
        cardToHand('own', picked.card);
        const el = document.getElementById('bfHand').lastElementChild;
        if (el) el.style.visibility = 'hidden';
        await centerToSlot(picked, (el || document.getElementById('bfHand')).getBoundingClientRect());
        if (el) el.style.visibility = '';
      } else {
      sendToMana('own', picked.card);
      const el = [...document.querySelectorAll('#bfMana .bf-mana-card')].pop();
      if (el) el.style.visibility = 'hidden';
      await centerToSlot(picked, (el || document.getElementById('bfMana')).getBoundingClientRect());
      if (el) el.style.visibility = '';
      }
    } else flashNote(toHand ? '手札には加えませんでした' : 'マナゾーンには置きませんでした');
    await centerGatherTo(rest, graveTopRect());
    rest.forEach(x => { const i = ownGrave.indexOf(x.card); if (i >= 0) { ownGrave.splice(i, 1); ownGrave.push(x.card); } });   // 山に積んだ順に、墓地の並びも合わせる
    showGrave(ownGrave.length, ownGrave[ownGrave.length - 1]);
  }
  // ===== エンドフェイズ時の効果 =====
  //   墓標(card.endPhase.graveToHand): 墓地から好きなカードを1枚、手札に加える
  //   影の使い魔の【いたずら】(card.trickster): スタンド状態のユニットをレストにして、次の自分のスタンドフェイズまで「挑発」を得る
  async function endPhaseEffects(side, S) {
    const run = runId;
    const units = () => ['attack', 'standby'].flatMap(z => fieldOf(side)[z]).filter(Boolean);
    const who = side === 'own' ? '' : '相手の';
    const grave = () => (side === 'own' ? ownGrave : oppGrave);
    // 効果を実行する
    const doGrave = async (e) => { flashNote(who + e.card.name + ' のエンドフェイズ効果'); await S(graveToMana(side, e.card, 'hand')); };
    const doTrick = async (e) => {
      e.rested = true; e.taunting = true;
      flashNote(who + e.card.name + ' の【いたずら】: 次のスタンドフェイズまで挑発を得ます');
      if (side === 'own') renderField(); else renderOppField();
      await S(sleep(400));
    };
    const usable = (e) => (e.card.endPhase && e.card.endPhase.graveToHand && grave().length > 0) || (e.card.trickster && !e.rested && !e.taunting);
    if (side === 'own') {
      // 発動できるユニットに枠線がつく。タップして「発動する / キャンセル」を選ぶ。使わないときは、そのままターン終了を押す
      //   ここでは待たずに、後片づけの関数(finish)を返す。呼び出し側が「ターン終了」を待ったあとで finish() を呼ぶ
      const stage = document.getElementById('battleStage');
      const done = new Set();
      const ready = () => units().filter(e => !done.has(e) && usable(e));
      const mark = () => units().forEach(e => { const el = fieldEl('own', e); if (el) el.classList.toggle('eff-ready', ready().includes(e)); });
      mark();
      if (!ready().length) return null;
      flashNote('エンドフェイズ: 光っているユニットをタップすると、効果を発動できます');
      let running = Promise.resolve();
      async function onTap(ev) {
        if (busy) return;
        const e = ready().find(x => { const el = fieldEl('own', x); return el && el.contains(ev.target); });
        if (!e) return;
        ev.stopPropagation();
        running = (async () => {
          const text = e.card.trickster && !(e.card.endPhase && e.card.endPhase.graveToHand)
            ? '「' + e.card.name + '」をレスト状態にして、次の自分のスタンドフェイズまで「挑発」を得ます。'
            : '墓地から好きなカードを1枚、手札に加えます。';
          const ok = await askChoice(e.card.name + ' の効果', text + '発動しますか?', [['発動する', true], ['キャンセル', false]]);
          if (run !== runId) return;
          if (ok) {
            done.add(e);
            if (e.card.endPhase && e.card.endPhase.graveToHand) await doGrave(e); else await doTrick(e);
          }
          if (run === runId) mark();
        })();
        await running;
      }
      stage.addEventListener('click', onTap, true);
      return async () => {
        await running;   // 選んでいる最中なら、終わるまで待つ
        stage.removeEventListener('click', onTap, true);
        units().forEach(e => { const el = fieldEl('own', e); if (el) el.classList.remove('eff-ready'); });
      };
    }
    for (const e of units().filter(x => x.card.endPhase && x.card.endPhase.graveToHand)) {
      if (run !== runId) return;
      if (!grave().length) break;
      await doGrave(e);
    }
    for (const e of units().filter(x => x.card.trickster)) {
      if (run !== runId) return;
      if (e.rested || e.taunting) continue;
      if (cpuGame && fieldOf('opp').attack.includes(e)) await doTrick(e);   // CPU: アタックラインにいるものは、挑発で守る
    }
  }
  // 破壊されたカードを、墓地ではなくマナゾーンへ、レスト状態で置く。次のスタンドフェイズでスタンドに戻る
  function sendToMana(side, card) {
    card = baseCardOf(card);
    if (!manaOk(card)) { cardToGrave(side, card); return; }   // エーススペックはマナに置けないので、墓地へ
    if ((side === 'own' ? manaCards : oppMana).length >= MANA_MAX) { cardToGrave(side, card); flashNote('マナゾーンがいっぱいなので、' + card.name + ' は墓地へ置かれました'); return; }
    if (side === 'own') { manaCards.push({ card, tapped: true, locked: false }); renderMana(); }
    else { oppMana.push({ card, tapped: true, locked: false }); renderOppMana(); }
    flashNote((side === 'own' ? '' : '相手の') + card.name + ' は、マナゾーンに置かれました');
  }
  // 場のユニット(el)が、表向きのまま、そのまま墓地の山へ飛んでいく
  async function unitToGraveAnim(side, card, el) {
    const stage = document.getElementById('battleStage');
    const sr = stage.getBoundingClientRect();
    const hand = document.getElementById('bfHand');
    const probe = document.createElement('div'); probe.className = 'bf-hand-card'; probe.style.visibility = 'hidden'; hand.appendChild(probe);
    const w = probe.offsetWidth, h = probe.offsetHeight; probe.remove();
    const from = el.getBoundingClientRect();
    const rect = pileTopRect(side === 'own' ? 'bfGravePile' : 'oppGravePile');
    const s = makeCenterCard(card, w, h, from.left + from.width / 2, from.top + from.height / 2, sr);
    s.fly.classList.add('calm');
    stage.appendChild(s.fly);
    s.sc = Math.min(1.2, from.width / w);
    s.cur = flyT(0, 0, s.sc, side === 'opp' ? 180 : 0, -180);
    s.fly.style.transform = s.cur;
    el.style.visibility = 'hidden';
    const ratio = Math.min(1, (rect.height / rect.width) / (h / w));
    const tilt = Math.acos(ratio) * 180 / Math.PI;
    await sleepMs(120);
    await centerMove(s, { x: rect.left + rect.width / 2 - s.tx, y: rect.top + rect.height / 2 - s.ty, sc: rect.width / w, rot: side === 'opp' ? 180 : 0, rx: -180 + tilt }, 650, 'cubic-bezier(0.5, 0, 0.7, 1)');
    s.fly.remove();
  }
  async function destroyUnit(side, entry, opts) {   // opts.sacrifice: 生贄(破壊ではないので、「破壊されたとき」の効果は働かない)
    const loc = locate(side, entry);
    if (!loc) return;
    // 不滅の夜ヴァルシア: 破壊されるとき、ほかの吸血鬼を生贄にして、場にとどまる(HPも全回復する)
    const sv = !(opts && opts.sacrifice) && entry.card.onDestroy && entry.card.onDestroy.surviveBySacrifice;
    if (sv) {
      const fodder = ['attack', 'standby'].flatMap(z => fieldOf(side)[z]).filter(e => e && e !== entry && (e.card.tags || []).includes(sv));
      if (fodder.length) {
        let pick;
        if (side === 'own') {
          const v = await askChoice(entry.card.name + ' の効果', '破壊されます。ほかの吸血鬼を1体生贄にして、場にとどまりますか?', fodder.map((e, i) => ['「' + e.card.name + '」を生贄にする', i]).concat([['とどまらない', -1]]));
          pick = v >= 0 ? fodder[v] : null;
        } else pick = fodder.slice().sort((a, b) => cpuValue(a.card) - cpuValue(b.card))[0];
        if (pick) {
          flashNote((side === 'own' ? '' : '相手の') + entry.card.name + ' の効果: ' + pick.card.name + ' を生贄にして、場にとどまります');
          await destroyUnit(side, pick, { sacrifice: true });
          entry.damage = 0;
          if (side === 'own') renderField(); else renderOppField();
          await sleep(500);
          return false;
        }
      }
    }
    const el = fieldEl(side, entry);
    const toGrave = !((side === 'own' && ['anima', 'ace'].includes(getCardType(entry.card))) || (side === 'opp' && cpuGame && ['anima', 'ace'].includes(getCardType(entry.card))) || (entry.card.onDestroy && entry.card.onDestroy.toMana));
    if (el && toGrave) await unitToGraveAnim(side, entry.card, el);   // 破壊されたユニットは、その場から直接墓地へ飛んでいく
    else if (el) {
      await el.animate([
        { opacity: 1, filter: 'brightness(1)', transform: getComputedStyle(el).transform },
        { opacity: 0, filter: 'brightness(3)', transform: 'scale(1.25)' }
      ], { duration: 450, fill: 'forwards' }).finished.catch(() => null);
    }
    fieldOf(side)[loc.zone][loc.index] = null;
    // 場に残った味方の「ユニットが破壊されるたび」の能力(永劫の勇者ルークなど: passive.allyDestroyedAtk)
    if (!(opts && opts.sacrifice)) ['attack', 'standby'].flatMap(z => fieldOf(side)[z]).filter(e => e && e.card.passive && e.card.passive.allyDestroyedAtk).forEach(e => {
      e.atkPerm = (e.atkPerm || 0) + e.card.passive.allyDestroyedAtk;
      floatHeal(e, 0, side, 'ATK +' + e.card.passive.allyDestroyedAtk);
      flashNote((side === 'own' ? '' : '相手の') + e.card.name + ' のATKが +' + e.card.passive.allyDestroyedAtk + ' されました');
    });
    if (side === 'opp' && !(opts && opts.sacrifice) && animaHome && ether < ETHER_MAX) { ether++; renderEther(ether - 1); }   // 相手のユニットを破壊すると、エーテルが1つ溜まる
    if (side === 'own' && !(opts && opts.sacrifice) && cpuGame && oppAnimaHome && oppEther < ETHER_MAX) { oppEther++; renderEther(undefined, oppEther - 1); }   // CPUも、こちらのユニットを破壊するとエーテルが溜まる
    if (side === 'own' && getCardType(entry.card) === 'anima') { animaHome = true; refreshOwnAnima(); }   // アニマは、破壊されるとアニマゾーンへ戻る
    else if (side === 'own' && getCardType(entry.card) === 'ace') sealAce(entry.card);                     // エーススペックは、封印されて手札へ戻る
    else if (side === 'opp' && cpuGame && getCardType(entry.card) === 'anima') { oppAnimaHome = true; refreshOppAnima(); }
    else if (side === 'opp' && cpuGame && getCardType(entry.card) === 'ace') { oppHandCards.push(Object.assign({}, baseCardOf(entry.card), { sealed: SEAL_TURNS })); oppHandN = oppHandCards.length; renderOppHand(oppHandN); }
    else if (entry.card.onDestroy && entry.card.onDestroy.toMana) sendToMana(side, entry.card);   // 破壊されたとき、マナゾーンに置かれるカード
    else cardToGrave(side, entry.card);
    (entry.weapons || []).concat(entry.under || []).forEach(w => {   // 下に入っていたウェポン・進化前ユニットは墓地へ(オリジンになっていたアニマは、アニマゾーンへ)
      if (side === 'own' && w.isOrigin) { animaHome = true; refreshOwnAnima(); } else if (side === 'opp' && cpuGame && w.isOrigin) { oppAnimaHome = true; refreshOppAnima(); } else cardToGrave(side, w);
    });
    if (side === 'own') renderField(); else renderOppField();
    if (entry.card.onDestroy && entry.card.onDestroy.summonToken) await summonTokens(side, entry.card.onDestroy.summonToken, sleep);   // 退場時に、トークンを召喚する
    await leaveWithMate(side, entry);   // 愛人の絆: 一緒に場を離れる
    await breakEngaged(side, entry);    // エンゲージリングの絆: 片方が破壊されたら、もう片方も破壊される
    updateDevButtons();
  }
  // ユニット同士の戦闘: 攻撃側が、攻撃先にATK分のダメージを与える。
  //   受けた側のHPが0になれば破壊(反撃なし)。HPが残って破壊されなければ、受けた側が攻撃側へ、自分のATK分の反撃ダメージを与える
  function floatDamage(side, entry, n) {
    const el = fieldEl(side, entry);
    if (!el) return;
    const stage = document.getElementById('battleStage');
    const sr = stage.getBoundingClientRect(), r = el.getBoundingClientRect();
    const t = document.createElement('div');
    t.className = 'bf-dmg';
    t.textContent = '-' + n;
    t.style.left = (r.left + r.width / 2 - sr.left) + 'px';
    t.style.top = (r.top + r.height / 3 - sr.top) + 'px';
    stage.appendChild(t);
    t.animate([{ transform: 'translate(-50%, 0) scale(0.6)', opacity: 0 }, { transform: 'translate(-50%, -1cqw) scale(1.2)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%, -3cqw) scale(1)', opacity: 0 }], { duration: 900 }).finished.catch(() => null).then(() => t.remove());
    el.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(2.2) saturate(2)', offset: 0.2 }, { filter: 'brightness(1)' }], { duration: 400 });
  }
  // side のユニットに n ダメージ。HPが0になったら破壊して true を返す
  async function dealDamage(side, entry, n, wait = 550) {
    const hpBefore = entryHp(entry), maxHp = entryMaxHp(entry);
    entry.damage = (entry.damage || 0) + n;
    floatDamage(side, entry, n);
    await sleep(wait);
    if (entryHp(entry) <= 0) {
      if ((await destroyUnit(side, entry)) !== false) return true;   // ヴァルシアのように、とどまったときは、破壊されていない
      if (side === 'own') renderField(); else renderOppField();
      return false;
    }
    const heal = entry.card.passive && entry.card.passive.halfHpHeal;   // 「HPが半分をきるたび」(永劫の勇者ルークなど): 半分以上から、半分未満になったときに回復する
    if (heal && hpBefore * 2 >= maxHp && entryHp(entry) * 2 < maxHp) {
      const got = Math.min(heal, entry.damage);
      entry.damage -= got;
      floatHeal(entry, got, side);
      flashNote((side === 'own' ? '' : '相手の') + entry.card.name + ' のHPが半分をきったので、HPが ' + got + ' 回復しました');
      await sleep(500);
    }
    if (side === 'own') renderField(); else renderOppField();   // HPの表示を更新
    return false;
  }
  // 紅血の吸血鬼: 与えたダメージ分、自分のHPを回復する(card.lifesteal)
  function lifestealHeal(side, entry, n) {
    if (!entry.card.lifesteal || n <= 0 || !(entry.damage > 0) || !sideOfEntry(entry)) return;
    const got = Math.min(n, entry.damage);
    entry.damage -= got;
    floatHeal(entry, got, side);
    flashNote((side === 'own' ? '' : '相手の') + entry.card.name + ' のHPが ' + got + ' 回復しました');
    if (side === 'own') renderField(); else renderOppField();
  }
  // 血追いの狩人: 傷を負った(ダメージを受けている)ユニットをアタックすると、ダメージが2倍になる(card.doubleVsDamaged)
  const combatDamage = (atkEntry, defEntry) => entryAtk(atkEntry) * (atkEntry.card.doubleVsDamaged && (defEntry.damage || 0) > 0 ? 2 : 1);
  async function resolveCombat(atk, def, ig) {   // ig: 能力を受けない攻撃(狂愛イリス)。みちづれなどの、相手の能力が働かない
    const a = combatDamage(atk.entry, def.entry), d = combatDamage(def.entry, atk.entry);
    if (await dealDamage(def.side, def.entry, a, 260)) {
      lifestealHeal(atk.side, atk.entry, a); flashNote('受けたユニットを破壊しました');
      if (!ig) await takeAlong(def, atk);   // 呪縛: 破壊した相手ユニットを、みちづれにする(能力を受けない攻撃では、働かない)
      return;
    }   // 耐えられたら、すぐ反撃のダメージが入る
    lifestealHeal(atk.side, atk.entry, a);
    flashNote('耐えた! 反撃で ' + d + ' ダメージ');
    const killed = await dealDamage(atk.side, atk.entry, d);
    lifestealHeal(def.side, def.entry, d);
    if (killed) { flashNote('反撃を受けて、攻撃したユニットが破壊されました'); await takeAlong(atk, def); }
  }
  // みちづれ(card.onDestroyedByUnit.destroyAttacker): 相手ユニットに破壊されたとき、破壊した相手ユニットも破壊する。dead が破壊された側、killer が破壊した側
  async function takeAlong(dead, killer) {
    if (!dead.entry.card.onDestroyedByUnit || !dead.entry.card.onDestroyedByUnit.destroyAttacker) return;
    if (!locate(killer.side, killer.entry)) return;
    flashNote(dead.entry.card.name + ' の効果: ' + killer.entry.card.name + ' をみちづれにしました');
    await sleep(500);
    await destroyUnit(killer.side, killer.entry);
  }

  function askChoice(title, note, options) {
    return new Promise(resolve => {
      const o = overlayEl();
      o.textContent = '';
      const box = document.createElement('div');
      box.className = 'bf-ask';
      box.innerHTML = '<div class="bf-ask-title"></div><div class="bf-ask-note"></div><div class="bf-ask-buttons"></div>';
      box.querySelector('.bf-ask-title').textContent = title;
      box.querySelector('.bf-ask-note').textContent = note;
      options.forEach(([label, value]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'menu-btn back';
        btn.textContent = label;
        btn.addEventListener('click', () => { hideOverlay(); resolve(value); });
        box.querySelector('.bf-ask-buttons').appendChild(btn);
      });
      o.appendChild(box);
      o.classList.remove('hidden');
    });
  }
  // ブロックするユニットを、場のスタンド状態のユニットの中から選ぶ。やめたら null
  let blockPicker = null;
  // 山札の上から見たカードの一覧を出して、対象(isTarget)から1枚を選ぶ。「召喚しない」を選ぶと null を返す
  const typeLabelOf = (c) => { const g = TAG_GROUPS.find(g => g.id === 'type'); const t = g && g.tags.find(t => (c.tags || []).includes(t.id)); return t ? t.label : ''; };
  function pickFromLooked(title, note, list, isTarget, cancelLabel) {
    return new Promise(resolve => {
      const o = overlayEl();
      o.textContent = '';
      o.classList.add('top');
      const box = document.createElement('div');
      box.className = 'bf-ask';
      box.innerHTML = '<div class="bf-ask-title"></div><div class="bf-ask-note"></div><div class="bf-look"></div><div class="bf-ask-buttons"></div>';
      box.querySelector('.bf-ask-title').textContent = title;
      box.querySelector('.bf-ask-note').textContent = note;
      const finish = (c) => { hideOverlay(); resolve(c); };
      list.forEach(c => {
        const b = document.createElement('button');
        b.type = 'button';
        const ok = isTarget(c);
        b.className = 'bf-look-card' + (ok ? ' ok' : '');
        paintCard(b, c);
        b.disabled = !ok;
        b.innerHTML = '<b></b><span></span>';
        b.querySelector('b').textContent = c.name;
        b.querySelector('span').textContent = (c.atk != null && c.hp != null ? 'ATK ' + cardAtk(c) + ' / HP ' + cardHp(c) : typeLabelOf(c));   // スペルなどは、仮のATK/HPを出さず種類を出す
        if (ok) b.addEventListener('click', () => finish(c));
        box.querySelector('.bf-look').appendChild(b);
      });
      if (cancelLabel !== false) {          // false のときは、やめられない(必ず1枚選ぶ)
        const none = document.createElement('button');
        none.type = 'button';
        none.className = 'menu-btn back';
        none.textContent = cancelLabel || '召喚しない';
        none.addEventListener('click', () => finish(null));
        box.querySelector('.bf-ask-buttons').appendChild(none);
      }
      o.appendChild(box);
      o.classList.remove('hidden');
    });
  }
  // 墓地から除外するカードを、n枚選ぶ(光っているカードが除外に使える)。選び終えて「除外する」を押すと、選んだカードの配列を返す。やめたら null
  function pickGraveExile(title, note, list, isTarget, n) {
    return new Promise(resolve => {
      const o = overlayEl();
      o.textContent = '';
      o.classList.add('top');
      const box = document.createElement('div');
      box.className = 'bf-ask';
      box.innerHTML = '<div class="bf-ask-title"></div><div class="bf-ask-note"></div><div class="bf-look"></div><div class="bf-ask-buttons"></div>';
      box.querySelector('.bf-ask-title').textContent = title;
      const noteEl = box.querySelector('.bf-ask-note');
      const chosen = [];
      const go = document.createElement('button');
      go.type = 'button'; go.className = 'menu-btn back'; go.disabled = true;
      const refresh = () => { noteEl.textContent = note + '(' + chosen.length + '/' + n + '枚)'; go.textContent = '除外して進化する'; go.disabled = chosen.length !== n; };
      list.forEach(c => {
        const b = document.createElement('button');
        b.type = 'button';
        const ok = isTarget(c);
        b.className = 'bf-look-card' + (ok ? ' ok' : '');
        paintCard(b, c);
        b.disabled = !ok;
        b.innerHTML = '<b></b><span></span>';
        b.querySelector('b').textContent = c.name;
        b.querySelector('span').textContent = (c.atk != null && c.hp != null ? 'ATK ' + cardAtk(c) + ' / HP ' + cardHp(c) : typeLabelOf(c));
        if (ok) b.addEventListener('click', () => {
          const i = chosen.indexOf(c);
          if (i >= 0) { chosen.splice(i, 1); b.classList.remove('sel'); }
          else if (chosen.length < n) { chosen.push(c); b.classList.add('sel'); }
          refresh();
        });
        box.querySelector('.bf-look').appendChild(b);
      });
      const cancel = document.createElement('button');
      cancel.type = 'button'; cancel.className = 'menu-btn back'; cancel.textContent = 'やめる';
      cancel.addEventListener('click', () => { hideOverlay(); resolve(null); });
      go.addEventListener('click', () => { if (chosen.length === n) { hideOverlay(); resolve(chosen.slice()); } });
      box.querySelector('.bf-ask-buttons').append(go, cancel);
      refresh();
      o.appendChild(box);
      o.classList.remove('hidden');
    });
  }
  // 空いている枠を、自分で選ぶ。押した枠 { zone, index } を返す(candidates は選べる枠の一覧)
  function pickEmptySlot(title, candidates) {
    return new Promise(resolve => {
      const o = overlayEl();
      o.textContent = '';
      o.classList.add('top');
      const box = document.createElement('div');
      box.className = 'bf-ask';
      box.innerHTML = '<div class="bf-ask-title"></div><div class="bf-ask-note">光っている空きの枠を押します。</div>';
      box.querySelector('.bf-ask-title').textContent = title;
      o.appendChild(box);
      o.classList.remove('hidden');
      const elOf = (c) => document.querySelectorAll((c.zone === 'attack' ? '#bfAttack' : '#bfStandby') + ' .bf-slot')[c.index];
      const marked = candidates.map(elOf).filter(Boolean);
      marked.forEach(el => el.classList.add('slot-pick'));
      const onDown = (event) => {
        const hit = document.elementFromPoint(event.clientX, event.clientY);   // 3D傾きの盤面では、イベントの対象がずれることがあるので、押した場所から調べる
        const el = hit && hit.closest('#bfAttack .bf-slot, #bfStandby .bf-slot');
        const chosen = el && candidates.find(c => elOf(c) === el);
        if (!chosen) return;
        event.stopPropagation(); event.preventDefault();
        const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };   // このあとのクリックで、召喚したカードの拡大表示が開かないようにする(pickBlocker と同じ)
        window.addEventListener('click', swallow, true);
        setTimeout(() => window.removeEventListener('click', swallow, true), 500);
        window.removeEventListener('pointerdown', onDown, true);
        marked.forEach(m => m.classList.remove('slot-pick'));
        hideOverlay();
        resolve(chosen);
      };
      window.addEventListener('pointerdown', onDown, true);
    });
  }
  function pickBlocker(cancelLabel, opts = {}) {
    return new Promise(resolve => {
      const o = overlayEl();
      o.textContent = '';
      o.classList.add('top');
      const box = document.createElement('div');
      box.className = 'bf-ask';
      box.innerHTML = '<div class="bf-ask-title"></div><div class="bf-ask-note"></div><div class="bf-ask-buttons"></div>';
      box.querySelector('.bf-ask-title').textContent = opts.title || 'ユニットを選んでください';
      box.querySelector('.bf-ask-note').textContent = opts.note || 'ユニットをタップします。';
      const candidates = () => opts.list || standingUnits('own');
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'menu-btn back';
      cancel.textContent = cancelLabel;
      box.querySelector('.bf-ask-buttons').appendChild(cancel);
      o.appendChild(box);
      o.classList.remove('hidden');
      const pside = opts.side || 'own';   // 'opp': 相手のユニットを選ぶ
      const marked = candidates().map(e => fieldEl(pside, e)).filter(Boolean);
      marked.forEach(el => el.classList.add('block-candidate'));
      const finish = (entry) => {
        window.removeEventListener('pointerdown', onDown, true);
        blockPicker = null;
        marked.forEach(el => el.classList.remove('block-candidate'));
        hideOverlay();
        resolve(entry);
      };
      blockPicker = (el) => {
        const entry = candidates().find(e => fieldEl(pside, e) === el);
        if (entry) finish(entry);
      };
      // 押した瞬間に選ぶ。押された場所にあるカードを elementFromPoint で調べる(3D傾きの盤面で、イベントの対象がずれることがあるため)
      const onDown = (event) => {
        const hit = document.elementFromPoint(event.clientX, event.clientY);
        let el = hit && hit.closest(pside === 'opp' ? '#oppAttack .bf-slot.filled, #oppStandby .bf-slot.filled' : '#bfAttack .bf-slot.filled, #bfStandby .bf-slot.filled');
        if (!el) el = marked.find(m => { const r = m.getBoundingClientRect(); return event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom; });   // 相手の盤面は上にかぶさる層があるので、押した場所が候補の枠の中かどうかでも調べる
        if (!el || !blockPicker) return;
        event.stopPropagation();
        event.preventDefault();
        const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };   // このあとのクリックで拡大表示が開かないようにする
        window.addEventListener('click', swallow, true);
        setTimeout(() => window.removeEventListener('click', swallow, true), 500);
        blockPicker(el);
      };
      window.addEventListener('pointerdown', onDown, true);
      cancel.addEventListener('click', () => finish(null));
    });
  }

  // こちらのライフへのアタック(相手が攻撃してきたとき)
  async function resolveAttackOnOwn(atkEntry, run) {
    if (entryHit(atkEntry) <= 0) { flashNote(atkEntry.card.name + ' は、ライフにダメージを与えられません'); return; }
    if (ownLife.length === 0) { endGame(false); return; }   // ライフが0なら直接攻撃。通ったら負け(ブロックはない)
    await damageLife('own', entryHit(atkEntry), run);
  }
  // 相手のライフへのアタック(こちらが攻撃したとき)
  async function resolveAttackOnOpp(atkEntry, run) {
    if (!gameActive) {   // テストプレイ: 実際のライフのカードはないので、見た目の枚数だけ減らす(0になったら10に戻す)
      const n = Math.min(entryHit(atkEntry), oppLifeN);
      const els = Array.from(document.querySelectorAll('#oppLife .bf-life-card')).slice(oppLifeN - n);
      await Promise.all(els.map(c => c.animate([{ opacity: 1, filter: 'brightness(1.8)' }, { opacity: 0, filter: 'brightness(2.5)' }], { duration: 500, fill: 'forwards' }).finished.catch(() => null)));
      oppLifeN = oppLifeN - n > 0 ? oppLifeN - n : OPP_LIFE;
      renderLife(oppLifeN, 'oppLife', null);
      return;
    }
    if (entryHit(atkEntry) <= 0) { flashNote(atkEntry.card.name + ' は、ライフにダメージを与えられません'); return; }
    if (oppLife.length === 0) { endGame(true); return; }
    await damageLife('opp', entryHit(atkEntry), run);
  }

  // ===== 敗北の演出: 負けた側のカードが、ぜんぶパリンと割れて砕け散る =====
  // 手札・マナ・場・山札・墓地・ライフ・チェーンのカードに、ひびが入って、ガラスのように割れて飛び散る
  const SHATTER_TARGETS = {
    own: [['#bfHand > *', 'face'], ['#bfMana .bf-mana-card', 'face'], ['#bfAttack .bf-slot.filled, #bfStandby .bf-slot.filled', 'face'], ['#bfLife .bf-life-card', 'back'], ['#bfChainSlot.filled', 'back'], ['#bfAnima.filled', 'auto'], ['#bfDeckPile', 'back'], ['#bfGravePile', 'face']],
    opp: [['#oppHand > *', 'back'], ['#oppMana .bf-mana-card', 'face'], ['#oppAttack .bf-slot.filled, #oppStandby .bf-slot.filled', 'face'], ['#oppLife .bf-life-card', 'back'], ['#oppChainSlot.filled', 'back'], ['#oppAnima.filled', 'auto'], ['#oppDeckPile', 'back'], ['#oppGravePile', 'face']]
  };
  const clearShattered = () => document.querySelectorAll('.shattered, .shattered-slot').forEach(e => e.classList.remove('shattered', 'shattered-slot'));
  async function shatterSide(side) {
    const stage = document.getElementById('battleStage');
    const sr = stage.getBoundingClientRect();
    const items = [];
    SHATTER_TARGETS[side].forEach(([sel, look]) => document.querySelectorAll(sel).forEach(el => {
      if (el.classList.contains('bf-pile-empty')) return;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      items.push({ el, r, look: look === 'auto' ? (el.classList.contains('facedown') ? 'back' : 'face') : look });
    }));
    if (!items.length) return;
    const layer = document.createElement('div');
    layer.style.cssText = 'position:absolute;inset:0;z-index:90;pointer-events:none;overflow:visible';
    stage.appendChild(layer);
    const rnd = (a, b) => a + Math.random() * (b - a);
    const cx = sr.left + sr.width / 2, cy = sr.top + sr.height / 2;
    const parts = [];   // { wrap, shards:[{el, dx, dy, rot}], back }
    items.forEach(({ el, r, look }) => {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:absolute;left:' + (r.left - sr.left) + 'px;top:' + (r.top - sr.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
      const glow = document.createElement('div');   // ひびの間から光がもれる
      glow.style.cssText = 'position:absolute;inset:0;background:#fff;border-radius:4px;opacity:0.0';
      wrap.appendChild(glow);
      // 辺の上の点(角と、ばらつかせた途中の点)と、中心に近い点から、三角形に割る
      const pts = [[0, 0], [rnd(30, 70), 0], [100, 0], [100, rnd(30, 70)], [100, 100], [rnd(30, 70), 100], [0, 100], [0, rnd(30, 70)]];
      const c = [rnd(35, 65), rnd(35, 65)];
      const shards = pts.map((pt, i) => {
        const q = pts[(i + 1) % pts.length];
        const el2 = document.createElement('div');
        el2.style.cssText = 'position:absolute;inset:0;box-sizing:border-box;clip-path:polygon(' + c[0] + '% ' + c[1] + '%,' + pt[0] + '% ' + pt[1] + '%,' + q[0] + '% ' + q[1] + '%);' +
          (look === 'back' ? '' : 'background:linear-gradient(160deg,#5a45a8,#2c1d62);') + 'border:2px solid #e6d092;border-radius:4px;';
        if (look === 'back') el2.className = side === 'opp' ? 'shard-back shard-back-opp' : 'shard-back';   // 背面は、持ち主のスリーブ(相手はいつもの背面)
        wrap.appendChild(el2);
        const mx = (c[0] + pt[0] + q[0]) / 3 - 50, my = (c[1] + pt[1] + q[1]) / 3 - 50;   // 破片の向き(中心から外へ)
        return { el: el2, mx, my };
      });
      layer.appendChild(wrap);
      el.classList.add(el.classList.contains('bf-slot') ? 'shattered-slot' : 'shattered');   // 割れたあとは、カードだけ見えなくなる(場の枠は残す)。次のゲームを始めるまで
      parts.push({ wrap, glow, shards, r });
    });
    // ① 衝撃: 画面が白くひかって揺れ、カードにひびが入る(ひびの間が白くひかる)
    const flash = document.createElement('div');
    flash.style.cssText = 'position:absolute;inset:0;background:#fff;opacity:0';
    layer.appendChild(flash);
    flash.animate([{ opacity: 0.75 }, { opacity: 0 }], { duration: 320, easing: 'ease-out' });
    stage.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-8px,5px)' }, { transform: 'translate(7px,-6px)' }, { transform: 'translate(-5px,-3px)' }, { transform: 'translate(3px,4px)' }, { transform: 'translate(0,0)' }], { duration: 420 });
    parts.forEach(({ glow, shards }) => {
      glow.animate([{ opacity: 0 }, { opacity: 0.9 }], { duration: 380, fill: 'forwards' });
      shards.forEach(sh => sh.el.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: 'translate(' + sh.mx * 0.06 + 'px,' + sh.my * 0.06 + 'px) scale(0.985)' }], { duration: 380, fill: 'forwards', easing: 'ease-out' }));
    });
    await sleepMs(480);
    // ② パリン: 破片が外へ飛び散って、落ちながら回って消える
    const anims = [];
    parts.forEach(({ wrap, glow, shards, r }) => {
      glow.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 160, fill: 'forwards' });
      const wcx = r.left + r.width / 2, wcy = r.top + r.height / 2;
      const ox = (wcx - cx) * 0.25, oy = (wcy - cy) * 0.15;   // 画面の中心から外へも、少し広がる
      const delay = rnd(0, 220);
      shards.forEach(sh => {
        const dist = rnd(0.7, 2.0), fall = rnd(90, 320);
        const dx = sh.mx * dist * 1.6 + ox + rnd(-20, 20), dy = sh.my * dist * 1.6 + oy + fall;
        const rot = rnd(-260, 260), dur = rnd(900, 1500);
        anims.push(sh.el.animate([
          { transform: 'translate(' + sh.mx * 0.06 + 'px,' + sh.my * 0.06 + 'px) rotate(0deg) scale(0.985)', opacity: 1, offset: 0 },
          { opacity: 1, offset: 0.55 },
          { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(' + rot + 'deg) scale(0.8)', opacity: 0, offset: 1 }
        ], { duration: dur, delay, easing: 'cubic-bezier(0.2, 0.55, 0.4, 1)', fill: 'forwards' }).finished.catch(() => null));
      });
    });
    await Promise.all(anims);
    layer.remove();
  }
  // 勝敗: 直接攻撃が通った側の勝ち
  async function endGame(win, fromRemote) {
    if (matchOver) return;
    matchOver = true;
    if (cpuGame && !TUT.on) { missionCount('play'); if (win) missionCount('win'); }   // CPU戦は、勝っても負けても「遊んだ」に数える
    if (pvp && !fromRemote) pvpSend({ t: 'gameEnd', youWin: !win });   // 相手に、勝敗を伝える
    runId++;                                              // 動いている流れを止める
    blockPicker = null;
    turn.my = false; turn.phase = null; turn.oppPhase = null; nextResolve = null;
    updateDevButtons();
    await shatterSide(win ? 'opp' : 'own');   // 負けた側のカードが、ぜんぶ割れる
    const o = overlayEl();
    o.textContent = '';
    const banner = document.createElement('div');
    banner.className = 'bf-banner big';
    banner.textContent = win ? '勝利!' : '敗北…';
    o.appendChild(banner);
    o.classList.remove('hidden');
    const cpu = cpuGame;
    if (cpu && win && cpu.reward > 0 && window.claimCpuReward) {
      const got = await window.claimCpuReward(cpu.level, cpu.reward);
      const note = document.createElement('div');
      note.className = 'bf-ask-note';
      note.textContent = got === 'given' ? '夢晶石を' + cpu.reward + '個もらいました!' : got === 'already' ? '「' + cpu.levelName + '」の報酬は、今日はもう受け取り済みです(1日1回)' : '';
      o.appendChild(note);
    }
    await sleep(900);
    const buttons = document.createElement('div');
    buttons.className = 'bf-ask-buttons';
    [[cpu ? 'もう一度' : 'もう一度(テスト)', () => { hideOverlay(); if (cpu) window.startCpuBattle(cpu.cfg); else startGame(); }], ['ロビーへ戻る', () => closeBattle()]].filter(b => !pvp || b[0] === 'ロビーへ戻る').forEach(([label, fn]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'menu-btn back';
      btn.textContent = label;
      btn.addEventListener('click', fn);
      buttons.appendChild(btn);
    });
    o.appendChild(buttons);
  }
  // テストプレイ用のボタン: エーテルの増減、破壊モード
  document.getElementById('devEtherUp').addEventListener('click', () => { if (!gameActive && animaHome && ether < ETHER_MAX) { ether++; renderEther(ether - 1); updateDevButtons(); } });
  document.getElementById('devEtherReset').addEventListener('click', () => { if (!gameActive) { resetEther(); updateDevButtons(); } });
  document.getElementById('devDestroy').addEventListener('click', (event) => { if (gameActive) return; testDestroy = !testDestroy; event.currentTarget.classList.toggle('on', testDestroy); });
  window.battleDev.hurtOwn = (z, i, n) => { field[z][i].damage = (field[z][i].damage || 0) + n; renderField(); };   // (テスト用。あとで消す)
  window.battleDev.setEther = (n) => { ether = n; renderEther(); updateDevButtons(); };   // (テスト用。あとで消す)
  window.battleDev.destroyOwn = (zone, index) => destroyUnit('own', field[zone][index]);   // (テスト用。あとで消す)
  window.battleDev.own = () => ({ hand: handCards, deck: ownDeck, grave: ownGrave, mana: manaCards, renderAll: () => { renderHand(); renderMana(); deckCount = ownDeck.length; updateDeck(); renderPile(document.getElementById('bfGravePile'), ownGrave.length, ownGrave[ownGrave.length - 1]); document.getElementById('bfGrave').textContent = ownGrave.length; }, compassEffect, graveToMana, onEnter, openGrave, shatterSide, field, oppField: () => oppField, cpuPickAttack, attackAllowed, hasKw, summon: (card, z, i) => { draggedFrom.card = card; summon(z, i); }, castCard, playCast, aceCutin, renderField, renderOppField, turn, life: ownLife, setPhase: (p) => { turn.my = true; turn.phase = p; }, setOppChain: (c) => { oppChainSet = c; renderChain('oppChainSlot'); }, setChain: (card) => { draggedFrom.card = card; return setChain(card); } });   // (テスト用。あとで消す)
  window.battleDev.endGame = endGame;   // (テスト用。あとで消す)
  window.battleDev.oppState = () => ({ hand: oppHandCards, mana: oppMana, field: oppField, deck: oppDeck, grave: oppGrave, setEther: (n) => { oppEther = n; renderEther(undefined, n - 1); }, renderAll: () => { oppHandN = oppHandCards.length; renderOppHand(oppHandN); renderOppMana(); renderOppField(); } });   // (テスト用。あとで消す)

  let nextResolve = null;
  // フェイズが変わるときのカットイン: 帯が開いて、フェイズ名が横から入ってきて、抜けていく(自分は左から、相手は右から)
  async function phaseCutIn(phase, opp) {
    const label = (PHASES.find(([k]) => k === phase) || [])[1] || '';
    const box = document.getElementById('bfCutin');
    box.textContent = '';
    const band = document.createElement('div');
    band.className = 'bf-cutin-band' + (opp ? ' opp' : '');
    const text = document.createElement('div');
    text.className = 'bf-cutin-text';
    text.innerHTML = '<small></small><span></span>';
    text.querySelector('small').textContent = opp ? 'OPPONENT' : 'YOU';
    text.querySelector('span').textContent = label;
    box.append(band, text);
    box.classList.remove('hidden');
    const from = opp ? 40 : -40;
    await Promise.all([
      band.animate([
        { transform: 'scaleY(0)', opacity: 0 },
        { transform: 'scaleY(1)', opacity: 1, offset: 0.16 },
        { transform: 'scaleY(1)', opacity: 1, offset: 0.82 },
        { transform: 'scaleY(0)', opacity: 0 }
      ], { duration: 1050, easing: 'ease-out' }).finished,
      text.animate([
        { transform: 'translateX(' + from + 'cqw)', opacity: 0 },
        { transform: 'translateX(0)', opacity: 1, offset: 0.26, easing: 'ease-out' },
        { transform: 'translateX(' + (-from / 20) + 'cqw)', opacity: 1, offset: 0.74 },
        { transform: 'translateX(' + (-from) + 'cqw)', opacity: 0 }
      ], { duration: 1050, easing: 'ease-in' }).finished
    ]).catch(() => null);
    box.classList.add('hidden');
    box.textContent = '';
  }
  function updatePhaseUI() {
    const bar = document.getElementById('bfPhase');
    bar.classList.toggle('hidden', !(gameActive && turn.started));
    if (!gameActive || !turn.started) return;
    const list = document.getElementById('bfPhaseList');
    if (!list.children.length) PHASES.forEach(([key, label]) => { const s = document.createElement('span'); s.dataset.phase = key; s.textContent = label; list.appendChild(s); });
    Array.from(list.children).forEach(s => s.classList.toggle('current', s.dataset.phase === (turn.my ? turn.phase : turn.oppPhase)));
    const note = document.getElementById('bfPhaseNote');
    const btn = document.getElementById('bfPhaseNext');
    if (!turn.my) {
      const label = (PHASES.find(([k]) => k === turn.oppPhase) || [])[1];
      note.textContent = '相手のターン' + (label ? ': ' + label : '');
      btn.disabled = true;
      return;
    }
    const labels = { stand: 'メインフェイズへ', main: 'アタックフェイズへ', attack: 'エンドフェイズへ', end: 'ターンを終える' };
    btn.textContent = labels[turn.phase] || '次のフェイズへ';
    const blocked = needDraw() && deckCount >= 1 && handCards.length < MAX_HAND;
    btn.disabled = blocked || !nextResolve || !tutOk('next');
    if (turn.phase === 'stand') {
      if (turn.noDraw) note.textContent = '先攻1ターン目はドローできません';
      else if (blocked) note.textContent = '山札に触れて1枚ドローしてください';
      else note.textContent = '手札→マナゾーン(1枚まで) / マナ→アニマでエーテル' + (turn.moved ? '' : ' / 場のカード1枚をライン移動できます');
    } else if (turn.phase === 'attack') {
      note.textContent = 'アタックラインのユニットを、相手のライフか相手のユニットへドラッグでアタック' + (oppLife.length === 0 ? '(相手のライフは0: 直接攻撃できる)' : '');
    } else if (turn.phase === 'main') {
      note.textContent = 'マナをタップでレスト(使えるコスト ' + restedMana().length + ')→手札を場へドラッグして召喚';
    } else {
      note.textContent = '';
    }
    if (flash) note.textContent = flash;
  }
  const waitNext = () => new Promise(resolve => { nextResolve = resolve; updatePhaseUI(); });

  // スタンドフェイズ: 場にあるレスト状態のカードも、すべてスタンド状態に戻す(横向き→縦向き)
  function untapField() {
    [['attack', 'bfAttack'], ['standby', 'bfStandby']].forEach(([zone, boxId]) => {
      const box = document.getElementById(boxId);
      field[zone].forEach((entry, index) => {
        if (!entry || !entry.rested) return;
        entry.rested = false;
        if (box.children[index]) box.children[index].classList.remove('rested');
      });
    });
  }

  async function myTurnFlow(S, noDraw) {
    if (TUT.on && TUT.gate) await S(TUT.gate);   // チュートリアルは、はじめの説明が終わってから始まる
    await S(showBanner('あなたのターン', 1300));
    refreshOwnAnima();
    turn.my = true; turn.phase = 'stand'; turn.drew = false; turn.noDraw = noDraw; turn.placed = false; turn.moved = false; turn.supportUsed = false;
    pvpSend({ t: 'phase', p: 'stand' });
    await S(phaseCutIn('stand', false));
        if (!TUT.on && !ownDeck.length) {   // 山札がない状態で自分のスタンドフェイズが来たら、ライブラリーアウト。その時点で負け
              const libOut = !TUT.on && !ownDeck.length;   // 山札がない状態で自分のスタンドフェイズが来た
    if (libOut) turn.my = false;                 // その時点から、何も操作できないようにする
      await S(showBanner('山札がありません… ライブラリーアウト!', 2000));
      endGame(false);
      throw CANCEL;
    }
    // スタンドフェイズ: レスト状態のカードをすべてスタンドにする(いまはマナだけ。場のカードのレストはまだない)
    manaCards.forEach(m => { m.tapped = false; m.locked = false; });   // レストも、コストに使ってロックしたマナも、スタンドに戻る
    renderMana();
    untapField();
    ['attack', 'standby'].forEach(z => field[z].forEach(e => { if (e) { e.sick = false; e.atkBoost = 0; e.taunting = false; } }));   // 召喚酔いは、自分の次のターンで解ける。スペルによる一時的なATK上昇も、ここで消える
    renderField();
    if (!noDraw && handCards.length >= MAX_HAND) {   // 手札がいっぱいなら、ドローはできない(マナに置いて枚数を減らしても引けない)
      turn.drew = true;
      const note = document.getElementById('bfDeckNote');
      note.classList.add('show');
      setTimeout(() => note.classList.remove('show'), 3500);
    }
    updateDevButtons();
    tutEvent('phase:stand');
    await S(waitNext());                       // ドロー・マナ・エーテルを済ませて「メインフェイズへ」
    for (const phase of ['main', 'attack', 'end']) {
      turn.phase = phase;
      updateDevButtons();
      pvpSend({ t: 'phase', p: phase });
      await S(phaseCutIn(phase, false));
      tutEvent('phase:' + phase);
      const endFx = phase === 'end' ? await S(endPhaseEffects('own', S)) : null;   // エンドフェイズ時の効果(墓標・影の使い魔のいたずら)。使うかは、光ったユニットをタップして選ぶ
      await S(waitNext());
      if (endFx) await endFx();
    }
    // ターン終了時: 闘志の角笛のATK上昇が消える。クイックチャージのマナは墓地へ
    ['attack', 'standby'].forEach(z => field[z].forEach(e => { if (e) e.atkTurnBoost = 0; }));
    for (let i = manaCards.length - 1; i >= 0; i--) if (manaCards[i].quick) cardToGrave('own', manaCards.splice(i, 1)[0].card);
    if (pvp) ['attack', 'standby'].forEach(z => field[z].forEach(e => { if (e) e.moveLock = false; }));   // 対人: かけられた移動禁止は、自分のターン終了で解ける
    ['attack', 'standby'].forEach(z => field[z].forEach(e => { if (e) e.cursed = false; }));   // 呪縛による使用不可は、自分のターン終了で解ける
    manaCards.forEach(m => { m.cursed = false; });
    renderField(); renderMana();
    tickSeals();   // エンドフェイズを宣言するたび、封印が1ターン進む
    turn.my = false; turn.phase = null;
    updateDevButtons();
    pvpSend({ t: 'endTurn' });
  }
  // ===== 相手のターン(相手は、この画面の中で自動で動く) =====
  // 相手の動き: スタンド(スタンド・ドロー・マナを置く・たまにエーテル)→ メイン(払えるカードを召喚)→
  //             アタック(スタンド状態のユニットで、こちらのライフへアタック)→ エンド
  function renderOppMana() {
    renderManaZone(document.getElementById('oppMana'), oppMana, false);
  }
  function renderOppField(justSummoned) {
    [['attack', 'oppAttack'], ['standby', 'oppStandby']].forEach(([zone, boxId]) => {
      const box = document.getElementById(boxId);
      box.textContent = '';
      oppField[zone].forEach((entry, index) => {
        if (entry) {
          const el = makeFieldCard(entry.card, entry);
          el.classList.toggle('rested', entry.rested);
          el.classList.toggle('move-locked', !!entry.moveLock);
          el.classList.toggle('cursed', !!entry.cursed);
          if (justSummoned && justSummoned.zone === zone && justSummoned.index === index) {
            el.classList.add('summoning');
            if (justSummoned.noEntrance) el.dataset.noEntrance = '1';
            el.addEventListener('animationend', () => el.classList.remove('summoning'), { once: true });
          }
          box.appendChild(el);
          return;
        }
        const slot = document.createElement('div');
        slot.className = 'bf-slot';
        slot.innerHTML = '<span class="bf-compass"></span>';
        box.appendChild(slot);
      });
    });
  }


  // ===== CPUのライン移動(ふつう以上) =====
  // スタンドフェイズに1枚だけ、アタックライン⇔スタンバイラインを移動する(移動先にカードがあれば入れ替え)。
  // 強いユニットは前へ(アタックできる)、倒されそうなユニット・エースは後ろへ(守る)、挑発・守護は前へ(ライフを守る)
  async function cpuMoveLine(pause) {
    const foes = ['attack', 'standby'].flatMap(z => field[z]).filter(Boolean);
    const foeMax = Math.max(0, ...field.attack.filter(Boolean).map(entryAtk));       // 相手がこれからアタックしてくる、いちばん強いATK
    const threatened = (e) => entryHp(e) <= foeMax;
    const worth = (e, zone) => {
      if (!e) return 0;
      const c = e.card, ace = getCardType(c) === 'ace';
      let v = 0;
      if (zone === 'attack') {
        if (!e.rested && !e.sick) v += entryAtk(e) * 0.12;                              // 前にいれば、アタックできる
        if (hasKw(c, 'effect_taunt')) v += 40;                                          // 挑発は、前にいて、はじめて働く
        if (hasKw(c, 'effect_guard')) v += 40;                                          // 守護も、前にいて、はじめて働く
        if (threatened(e)) v -= Math.min(cpuValue(c) * (ace ? 0.14 : 0.07), ace ? 160 : 60);   // 倒されるなら、前は危ない(ただし、価値が高いほど引っ込みっぱなしにならないよう、上限をつける)
      } else {
        if (threatened(e) || ace) v += 10;                                              // 後ろなら安全
        v -= entryAtk(e) * 0.05 + 8;                                                    // でも、後ろにいては何もできない(出番を待つだけ損)
      }
      return v;
    };
    const moves = [];
    ['attack', 'standby'].forEach(fz => oppField[fz].forEach((e, fi) => {
      if (!e || e.moveLock || e.cursed) return;
      const tz = fz === 'attack' ? 'standby' : 'attack';
      oppField[tz].forEach((o, ti) => {
        if (o && (o.moveLock || o.cursed)) return;
        const before = worth(e, fz) + worth(o, tz);
        const after = worth(e, tz) + worth(o, fz);
        moves.push({ fz, fi, tz, ti, e, o, delta: after - before });
      });
    }));
    moves.sort((a, b) => b.delta - a.delta);
    const best = moves[0];
    if (!best || best.delta < (cpuLevelNo() === 3 ? 40 : 15)) return;
    const a0 = lineCenter('opp', best.fz, best.fi), b0 = lineCenter('opp', best.tz, best.ti);
    oppField[best.tz][best.ti] = best.e;
    oppField[best.fz][best.fi] = best.o || null;
    renderOppField();
    flashNote('相手が ' + best.e.card.name + ' を' + (best.tz === 'attack' ? 'アタック' : 'スタンバイ') + 'ラインへ移動しました');
    const jobs = [flyLine('opp', best.tz, best.ti, a0)];
    if (best.o) jobs.push(flyLine('opp', best.fz, best.fi, b0));
    await Promise.all(jobs);
    await pause(400);
  }

  // ===== CPUの頭脳(ふつう・むずかしい) =====
  // ふつう: 使えるカードの中から、思いつきで選んで使う。 むずかしい: カードのデータ(能力・コスト・進化前・武器種など)を読んで、順番を考えて使う。
  //   ・ドロー・サポートを先に使って手札を増やしてから、残りのマナで出す  ・エースの進化前ユニットを出して、同じターンに進化できるならそこまで組む
  //   ・登場時に山札から召喚できるなら、手札のエースの進化前を選ぶ  ・ATK上昇のスペルは、アタックできるユニットに使ってからアタックする
  //   ・アニマは、エースがいればオリジンにして、いなければユニットとして出す  ・チェーンは、余ったマナでセットしておく
  //   ・アタックは、倒せるユニットがいればそれを、危ないときはライフを選ぶ
  // CPUの強さ: 1=かんたん(思いつきで動く) / 2=ふつう(カードを読んで順番を考える) / 3=むずかしい(サーチ・ドロー・マナ加速・スタンバイなどを組み合わせて、コンボを狙う)
  const cpuLevelNo = () => !cpuGame ? 0 : ({ one: 1, two: 2, three: 3, four: 4, five: 5 }[cpuGame.level] || 1);
  // Lv.1〜2=1(思いつきで動く) / Lv.3=2(カードを読んで考える) / Lv.4〜5=3(コンボを狙う。Lv.4は、ときどき最善手を外す)
  const cpuTier = () => { const n = cpuLevelNo(); return n === 0 ? 0 : n <= 2 ? 1 : n === 3 ? 2 : 3; };
  const oppUnitsAll = () => ['attack', 'standby'].flatMap(z => oppField[z]).filter(Boolean);
  const oppAce = () => oppUnitsAll().find(e => getCardType(e.card) === 'ace') || null;
  const oppAceBase = (c) => oppUnitsAll().some(e => e.card.id === c.id);
  const oppFree = () => oppMana.filter(m => !m.tapped && !m.locked && !m.cursed);
  function oppPay(n) { oppFree().slice(0, n).forEach(m => { m.tapped = true; m.locked = true; }); renderOppMana(); }
  function oppRemoveHand(card) { const i = oppHandCards.indexOf(card); if (i >= 0) oppHandCards.splice(i, 1); oppHandN = oppHandCards.length; renderOppHand(oppHandN); }
  const oppSlot = () => ['attack', 'standby'].map(z => ({ zone: z, index: oppField[z].indexOf(null) })).find(s => s.index >= 0) || null;
  const oppEntry = (card, rested) => ({ card, rested: !!rested, sick: !hasKw(card, 'effect_haste'), damage: 0, weapons: [], under: [] });
  function refreshOppAnima() {
    if (!cpuGame && !pvp) return;
    fillAnimaSlot(document.getElementById('oppAnima'), oppAnimaHome ? animaOf(1) : null, true);
    renderEther();
  }
  // カードの価値(だいたいの強さ)。マナにするカードを選ぶときや、山札・墓地から選ぶときに使う
  function cpuValue(card) {
    const t = getCardType(card);
    let v;
    if (t === 'ace') v = 6000 + cardAtk(card);
    else if (isWeapon(card)) v = 600 + weaponAtk(card) / 2;
    else if (isCastCard(card)) v = card.onCast ? 900 : 300;
    else v = cardAtk(card) + cardHp(card) / 2 + (card.enter ? 400 : 0);
    if (oppHandCards.some(a => a.evolveFrom === card.id) && !oppAceBase(card)) v += 3000;   // エースの進化前ユニットは、とても大事
    return v;
  }
  // マナに置くカード: 価値がいちばん低いもの(すぐ出せないほど重いカードは、置きやすい)。エースと、その進化前は残す
  function cpuPickMana() {
    const mana = oppMana.length;
    const list = oppHandCards.filter(c => !(c.sealed > 0) && manaOk(c));
    if (!list.length) return null;
    const keep = (c) => cpuValue(c) - (cardCost(c) > mana + 3 ? 400 : 0) + (cardCost(c) <= mana + 1 ? 200 : 0) + (getCardType(c) === 'ace' ? 5000 : 0);
    return list.slice().sort((a, b) => keep(a) - keep(b))[0];
  }
  // むずかしい: ユニットを置く場所。攻撃力の低いユニットは、攻撃されにくいスタンバイラインへ(狙撃がなければ、スタンバイは攻撃されない)。進化前のユニットや強いユニットは、アタックラインへ
  function cpuSlot(card) {
    const free = (z) => ({ zone: z, index: oppField[z].indexOf(null) });
    const atk = free('attack'), sb = free('standby');
    if (atk.index < 0) return sb.index >= 0 ? sb : null;
    if (sb.index < 0) return atk;
    const aceBase = oppHandCards.some(a => a.evolveFrom === card.id);
    const lineUnits = oppField.attack.filter(Boolean).length;
    const blockerCard = hasKw(card, 'effect_taunt') || hasKw(card, 'effect_guard');
    if (cpuTier() === 3) {
      // むずかしい: 弱いユニットや、登場時の効果を使い終わったユニットは、スタンバイラインで守る。相手に強いユニットがいるなら、なおさら。強いユニット・守りのユニット・進化前は前へ
      const foeMax = Math.max(0, ...field.attack.filter(Boolean).map(entryAtk));
      // (後ろに下げたまま働かないユニットを増やさないよう、本当に倒されそうなときと、登場時の効果が目的のときだけ下げる)
      const weak = (foeMax > 0 && cardHp(card) <= foeMax && cardAtk(card) < 1500) || (card.enter && cardAtk(card) < 1200);
      const front = lineUnits;
      if (!aceBase && !blockerCard && weak && front >= 2) return sb;
      if (!aceBase && !blockerCard && front >= 4) return sb;
      return atk;
    }
    if (!aceBase && cardAtk(card) < 1000 && lineUnits >= 2 && !blockerCard) return sb;
    return atk;
  }
  // むずかしい: アタックの選び方。{ target: ユニット(entry) か null(ライフ), skip: true なら攻撃しない }
  function cpuPickAttack(entry) {
    const taunts = tauntsOf('own'), guarded = lineHas('own', 'effect_guard');
    const units = (hasKw(entry.card, 'effect_snipe') ? ['attack', 'standby'] : ['attack']).flatMap(z => field[z]).filter(Boolean);   // 狙撃がなければ、スタンバイラインは攻撃できない
    const A = entryAtk(entry), myHp = entryHp(entry);
    const blocker = (u) => hasKw(u.card, 'effect_taunt') || hasKw(u.card, 'effect_guard');   // ライフへの道をふさぐ守りのユニット
    const val = (u) => (entryAtk(u) + entryHp(u) / 2) / 10 + (getCardType(u.card) === 'ace' ? 300 : 0) + (getCardType(u.card) === 'anima' ? 150 : 0) + (u.card.enter ? 20 : 0) + (blocker(u) ? 60 : 0) + (u.weapons || []).length * 15;
    // いま攻撃できるユニットのヒットの合計: ライフを削りきれるなら、ライフに集中する
    const readyHits = oppField.attack.filter(e => e && !e.rested && !e.sick && !e.cursed).reduce((n, e) => n + entryHit(e), 0);
    const lethal = ownLife.length > 0 && readyHits >= ownLife.length;
    const opts = [];
    if (!taunts.length && !guarded) {
      if (ownLife.length === 0) return { target: null };   // ライフが0なら、直接攻撃で勝ち
      opts.push({ target: null, v: 120 + entryHit(entry) * 130 + (6 - ownLife.length) * 20 + (ownLife.length <= entryHit(entry) ? 300 : 0) + (lethal ? 800 : 0) + (cpuTier() === 3 ? 60 + (ownLife.length <= readyHits + 1 ? 120 : 0) : 0) });
    }
    (taunts.length ? taunts : units).forEach(u => {
      let v;
      const kills = A >= entryHp(u), diesBack = !kills && entryAtk(u) >= myHp, tradeBoth = kills && entryAtk(u) >= myHp;
      if (kills) v = val(u) + (tradeBoth ? 0 : 40) + (cpuTier() === 3 ? 30 : 0) - (tradeBoth ? val(entry) * (cpuTier() === 3 ? 0.4 : 0.6) : 0);   // 倒せる(反撃を受けないなら、おいしい)。相打ちは、自分の価値ぶん割り引く
      else v = A / 10 - (diesBack ? val(entry) : 0) - 10;                                  // 倒せないなら、反撃で自分が倒れるかを見る
      if (guarded && blocker(u) && kills) v += 120;                                        // 守りを崩せば、あとのユニットがライフに届く
      if (lethal && !taunts.length && !guarded) v -= 400;                                  // ライフを削りきれるなら、ユニットは狙わない
      opts.push({ target: u, v });
    });
    const best = opts.sort((a, b) => b.v - a.v)[0];
    if (!best || best.v <= (cpuTier() === 3 ? -25 : 0)) return { skip: true };   // むずかしいは、ほとんどの場合アタックする
    return { target: best.target };
  }
  async function oppChainReact() {
    const card = oppChainSet;
    if (!card) return;
    if (cpuTier() === 1 && Math.random() < 0.4) return;
    await showBanner('相手のチェーン!', 900);   // 発動を知らせるあいだも、セットしたカードは置いたまま見せる
    oppChainSet = null;
    renderChain();
    await playCast(card, 'チェーン', sleep, null, 'opp');
  }
  // メインフェイズの動き。1つずつ「いまいちばん良い行動」を選んで実行し、できる行動がなくなるまで繰り返す
  async function cpuMain(S, pause, smart, expert) {   // smart: むずかしい(完全に考える)。ふつうは smart が false で、考えた点数にばらつきを足す
    const st = { supportUsed: false };
    const rnd = () => Math.random() * 100;
    // ライブラリーアウト対策(ふつう以上): 山札が0の状態で自分のスタンドフェイズが来ると負け。ドローなどで山札を減らしすぎない。
    // 山札が残り少なくても、こちらのほうが相手(プレイヤー)の山札より多く残るなら(先に相手が尽きるなら)、気にしない
    const deckOk = (after) => {
      if (cpuTier() < 2) return true;
      if (after < 1) return false;
      return after >= 4 || after > ownDeck.length;
    };
    const noisy = !smart && cpuTier() === 1;   // ふつう: 点数どおりに動くが、ときどき別の手を選ぶ
    const wise = smart || noisy;
    for (let step = 0; step < 20; step++) {
      const free = oppFree().length;
      const ace = oppAce();
      const cands = [];
      const sc = (v) => (smart ? (cpuLevelNo() === 4 ? v * (0.82 + Math.random() * 0.36) : v) : noisy ? v * (0.6 + Math.random() * 0.8) : rnd());
      const readyAttackers = () => oppField.attack.filter(e => e && !e.rested && !e.sick && !e.cursed);
      // このカードを使った残りのマナで、手札からどれだけ使えるか(多いほど、マナを無駄にしない)
      const fillBonus = (cost) => {
        let rest = free - cost, used = cost;
        const pool = oppHandCards.filter(x => !(x.sealed > 0) && !isCastCard(x) && cardCost(x) > 0).map(cardCost).sort((a, b) => b - a);
        let skipped = false;
        pool.forEach(cc => { if (!skipped && cc === cost) { skipped = true; return; } if (cc <= rest) { rest -= cc; used += cc; } });
        return used * 3;
      };
      for (const card of oppHandCards.slice()) {
        if (card.sealed > 0) continue;
        const cost = cardCost(card);
        if (cost > free) continue;
        const type = getCardType(card);
        if (isCastCard(card)) {
          const support = hasKw(card, 'type_support');
          if (support && st.supportUsed) continue;
          const c = card.onCast || {};
          if (isChainCard(card)) { if (!oppChainSet) cands.push({ s: sc(10), kind: 'chain', card }); continue; }
          if (expert) {   // むずかしい: 状況を見て、使うサポートを選ぶ(サポートは1ターンに1枚)
            if (c.quickCharge) {   // マナ加速: これがあれば出せるカードが手札にあるときだけ
              const need = oppHandCards.filter(x => x !== card && cardCost(x) === free + 1 && !(x.sealed > 0) && (getCardType(x) !== 'ace' || oppUnitsAll().some(e => e.card.id === x.evolveFrom)));
              if (need.length) cands.push({ s: sc(96 + Math.max(...need.map(cardCost))), kind: 'cast', card, support });
              continue;
            }
            if (c.search) {
              const t = oppDeck.length && oppHandCards.length < MAX_HAND - 1 && deckOk(oppDeck.length - 1) ? cpuSearchTarget(c.search) : null;
              if (t) { const base = oppHandCards.some(a => a.evolveFrom === t.id) ? 30 : 0; cands.push({ s: sc(70 + base + Math.min(20, cpuValue(t) / 150)), kind: 'cast', card, support }); }
              continue;
            }
            if (c.trashDraw) {
              const others = oppHandCards.filter(x => x !== card && !(getCardType(x) === 'ace') && !oppHandCards.some(a => a.evolveFrom === x.id));
              const junk = others.slice().sort((a, b) => cpuValue(a) - cpuValue(b))[0];
              if (junk && deckOk(oppDeck.length - c.trashDraw.draw) && oppHandCards.length <= MAX_HAND - 2 && cpuValue(junk) < 1200) cands.push({ s: sc(78), kind: 'cast', card, support, ctx: { handCard: junk } });
              continue;
            }
            if (c.sacDraw) {
              const fodder = oppUnitsAll().filter(e => getCardType(e.card) === 'normal' && !oppHandCards.some(a => a.evolveFrom === e.card.id) && entryAtk(e) <= 900).sort((a, b) => cpuValue(a.card) - cpuValue(b.card))[0];
              if (fodder && deckOk(oppDeck.length - c.sacDraw.draw) && oppHandCards.length <= MAX_HAND - 3 && oppHandCards.length <= 3) cands.push({ s: sc(66), kind: 'cast', card, support, ctx: { unit: fodder } });
              continue;
            }
            if (c.turnAtk) {
              const mine = readyAttackers();
              const foes = ['attack', 'standby'].flatMap(z => field[z]).filter(Boolean);
              let best = null;
              mine.forEach(e => foes.forEach(u => { if (entryAtk(e) < entryHp(u) && entryHp(u) <= entryAtk(e) + c.turnAtk.amount && (!best || cpuValue(u.card) > best.v)) best = { e, v: cpuValue(u.card) }; }));
              if (best) cands.push({ s: sc(72), kind: 'cast', card, support, ctx: { unit: best.e } });
              continue;
            }
          }
          if (c.compass) { if (oppDeck.length && oppHandCards.length < MAX_HAND && deckOk(oppDeck.length - 1)) cands.push({ s: sc(90), kind: 'cast', card, support }); continue; }
          if (c.graveToMana) { if (oppGrave.some(g => g !== card)) cands.push({ s: sc(85), kind: 'cast', card, support }); continue; }
          if (c.draw) { if (oppDeck.length && oppHandCards.length < MAX_HAND - 1 && deckOk(oppDeck.length - c.draw)) cands.push({ s: sc(free - cost >= 1 ? 80 : 40), kind: 'cast', card, support }); continue; }
          if (c.reshuffleDraw) {
            const others = oppHandCards.filter(x => x !== card);
            const hold = others.some(x => getCardType(x) === 'ace' || oppHandCards.some(a => a.evolveFrom === x.id));
            const refill = smart && oppDeck.length <= 5 && others.length >= 3 && !deckOk(oppDeck.length - 1);   // 山札が少ないときは、手札を山札に戻せる、この効果で補う
            if (oppDeck.length && (smart ? ((others.length <= 1 && !hold) || refill) : others.length <= 3) && deckOk(oppDeck.length + others.length - c.reshuffleDraw)) cands.push({ s: sc(refill ? 92 : 65), kind: 'cast', card, support });
            continue;
          }
          if (c.atkBuff) {
            const rq = card.castRequires || {};
            if (rq.ace && !ace) continue;
            const ts = readyAttackers().filter(e => hasKw(e.card, c.atkBuff.race) && !(e.card.tags || []).includes(c.atkBuff.exceptType));
            if (!ts.length) continue;
            const target = wise ? ts.slice().sort((a, b) => entryAtk(b) - entryAtk(a))[0] : ts[Math.floor(Math.random() * ts.length)];
            cands.push({ s: sc(smart || noisy ? 62 : 100), kind: 'cast', card, support, ctx: { target } });
          }
          continue;
        }
        if (isWeapon(card)) {
          if (card.pairEquip) continue;   // エンゲージリングは、CPUは使わない
          const ts = oppUnitsAll().filter(e => canEquip(card, e));
          if (!ts.length) continue;
          const ready = (e) => (oppField.attack.includes(e) ? 1000 : 0) + (!e.rested && !e.sick ? 300 : 0);   // すぐ攻撃できるユニットに持たせる
          const target = wise ? ts.slice().sort((a, b) => ready(b) + entryAtk(b) - ready(a) - entryAtk(a))[0] : ts[Math.floor(Math.random() * ts.length)];
          cands.push({ s: sc(60 + weaponAtk(card) / 20), kind: 'equip', card, target });
          continue;
        }
        if (type === 'ace') {
          const base = oppUnitsAll().find(e => e.card.id === card.evolveFrom);
          if (base) cands.push({ s: sc(200), kind: 'evolve', card, base });
          continue;
        }
        if (type === 'normal' && hasKw(card, 'type_unit')) {
          if (card.evolveUnit) continue;   // (進化召喚するユニットは、CPUは使わない)
          let sac = null;
          if (card.sacrifice) {   // 生贄召喚: 価値の低いユニットを生贄にして、それより強いときだけ出す
            const fodder = oppUnitsAll().filter(e => !['ace', 'anima'].includes(getCardType(e.card))).sort((a, b) => cpuValue(a.card) - cpuValue(b.card));
            if (fodder.length < card.sacrifice) continue;
            sac = fodder.slice(0, card.sacrifice);
            if (cpuValue(card) < sac.reduce((n, e) => n + cpuValue(e.card), 0) * 1.3 + 500) continue;
          }
          const slot = (smart ? cpuSlot(card) : oppSlot()) || (sac ? locate('opp', sac[0]) : null);   // (むずかしいは、スタンバイラインも考えて使う)
          if (!slot) continue;
          let v = 20 + cpuValue(card) / 100 + cost * 2 + (cost === free ? (smart ? 16 : 8) : 0);   // マナをぴったり使い切れる手を好む
          const myAce = oppHandCards.find(a => a.evolveFrom === card.id && !(a.sealed > 0));
          if (myAce && !oppAceBase(card)) v += free >= cost + cardCost(myAce) ? 150 : 40;   // 進化前ユニット: 同じターンに進化まで繋げられるなら最優先
          if (hasKw(card, 'effect_taunt') && ['attack', 'standby'].flatMap(z => field[z]).filter(Boolean).length >= 2) v += 10;
          if (smart) v += fillBonus(cost);   // 手札のほかのカードも、マナを残さず出せる順番を選ぶ(Lv.3以上)
          if (expert) {   // 登場時にドロー・山札から召喚できるユニットは先に出す
            if (card.enter && card.enter.draw && oppDeck.length) v += 22;
            if (card.enter && card.enter.summonRace && oppDeck.some(x => getCardType(x) === 'normal' && (x.tags || []).includes('type_unit') && (x.tags || []).includes(card.enter.summonRace) && cardAtk(x) <= card.enter.maxAtk) && oppSlot()) v += 34;
          }
          if (card.enter && (card.enter.draw || card.enter.summonRace) && !deckOk(oppDeck.length - (card.enter.draw || 1))) v -= 80;   // 山札が危ないときは、登場時に山札を減らすユニットを後回しにする
          cands.push({ s: sc(v), kind: 'unit', card, slot, sac });
        }
      }
      if (oppAnimaHome && oppEther >= ETHER_MAX) {
        const anima = animaOf(1);
        const asOrigin = ace && originFits(ace.card, anima);
        if (asOrigin || oppSlot()) cands.push({ s: sc(asOrigin ? 180 : 120), kind: 'anima', asOrigin });
      }
      if (!cands.length) break;
      cands.sort((a, b) => b.s - a.s);
      const a = cands[0];
      if (a.kind === 'unit') {
        oppPay(cardCost(a.card)); await pause(500);
        oppRemoveHand(a.card);
        if (a.sac) for (const e of a.sac) { flashNote('相手が ' + e.card.name + ' を生贄にしました'); await S(destroyUnit('opp', e, { sacrifice: true })); }
        oppField[a.slot.zone][a.slot.index] = oppEntry(a.card);
        renderOppField({ zone: a.slot.zone, index: a.slot.index });
        await S(onEnter('opp', a.card, pause));
        await pause(1000);
      } else if (a.kind === 'cast' || a.kind === 'chain') {
        oppPay(cardCost(a.card)); await pause(400);
        oppRemoveHand(a.card);
        if (a.kind === 'chain') {
          oppChainSet = a.card; renderChain('oppChainSlot');
          flashNote('相手が、カードをチェーンにセットしました');
          await pause(900);
        } else {
          if (a.support) st.supportUsed = true;
          await S(playCast(a.card, a.support ? 'サポート' : 'スペル', pause, a.ctx, 'opp'));
          await pause(500);
        }
      } else if (a.kind === 'equip') {
        oppPay(cardCost(a.card)); await pause(400);
        oppRemoveHand(a.card);
        const loc = locate('opp', a.target);
        (a.target.weapons = a.target.weapons || []).push(a.card);
        if (a.card.grantHaste) a.target.sick = false;
        renderOppField(Object.assign({}, loc, { noEntrance: true }));
        await S(slideWeaponUnder(loc.zone, loc.index, a.card, (a.target.under || []).length + a.target.weapons.length, false, 'opp'));
        flashNote('相手の' + a.target.card.name + ' に ' + a.card.name + ' が装備されました');
        await pause(700);
      } else if (a.kind === 'evolve') {
        oppPay(cardCost(a.card)); await pause(400);
        oppRemoveHand(a.card);
        const loc = locate('opp', a.base);
        await S(aceCutin(a.card));
        oppField[loc.zone][loc.index] = { card: a.card, rested: a.base.rested, sick: !hasKw(a.card, 'effect_haste'), damage: 0, weapons: a.base.weapons || [], under: [a.base.card].concat(a.base.under || []) };
        renderOppField(loc);
        flashNote('相手の' + a.base.card.name + ' が ' + a.card.name + ' に進化しました');
        await pause(900);
      } else if (a.kind === 'anima') {
        const anima = animaOf(1);
        oppAnimaHome = false; oppEther = 0;
        if (a.asOrigin) {
          const loc = locate('opp', ace);
          await S(flipUnder(anima));
          ace.under = (ace.under || []).concat([originOf(anima)]);
          refreshOppAnima(); renderOppField(Object.assign({}, loc, { noEntrance: true }));
          await S(slideWeaponUnder(loc.zone, loc.index, anima, ace.under.length + (ace.weapons || []).length, true, 'opp'));
          flashNote('相手の' + ace.card.name + ' に、オリジンが装備されました');
        } else {
          const slot = oppSlot();
          await S(aceCutin(anima, 'ANIMA'));
          oppField[slot.zone][slot.index] = oppEntry(anima);
          refreshOppAnima(); renderOppField(slot);
          flashNote('相手が ' + anima.name + ' を召喚しました');
        }
        await pause(900);
      }
    }
  }
  async function oppTurnFlow(S, oppFirstTurn) {
    const run = runId;
    const pause = (ms) => S(sleep(ms));
    turn.my = false; turn.phase = null; turn.oppPhase = null;
    updateDevButtons();
    await S(showBanner('相手のターン', 1300));
    tutEvent('oppturn');

    // スタンドフェイズ
    turn.oppPhase = 'stand'; updatePhaseUI();
    await S(phaseCutIn('stand', true));
        if (!TUT.on && !oppDeck.length) {   // 相手の山札がない状態で相手のスタンドフェイズが来たら、相手のライブラリーアウト(こちらの勝ち)
      await S(showBanner('相手の山札がありません… ライブラリーアウト!', 2000));
      endGame(true);
      throw CANCEL;
    }
    if (!oppFirstTurn && oppDeck.length && oppHandCards.length < MAX_HAND) {   // スタンドフェイズの最初に、必ずドロー(先攻1ターン目だけドローしない)
      oppHandCards.push(oppDeck.shift());
      oppHandN = oppHandCards.length;
      renderOppHand(oppHandN);
      await pause(700);
    }
    oppMana.forEach(m => { m.tapped = false; m.locked = false; });
    ['attack', 'standby'].forEach(z => oppField[z].forEach(e => { if (e) { e.rested = false; e.sick = false; e.atkBoost = 0; e.taunting = false; } }));
    renderOppMana(); renderOppField();
    await pause(600);
    const brain = !!cpuGame && !TUT.on;                                 // CPU戦は、どの強さでも、スペル・チェーン・アニマなどを使う
    const smart = brain && cpuTier() >= 2;
    const expert = brain && cpuTier() === 3;                            // むずかしい: コンボを考えて動く
    const mid = brain && cpuTier() === 1;                               // かんたん: 考えるが、ときどきうっかりする
    if (oppHandCards.some(manaOk) && oppMana.length < MANA_MAX && (TUT.on || smart || Math.random() < 0.8)) {              // 手札から1枚、マナへ
      const pick = smart || (mid && Math.random() < 0.7) ? cpuPickMana() : null;
      if (smart && !pick) { /* 置けるカードがない */ }
      else {
      const manaable = oppHandCards.filter(manaOk);
      const card = oppHandCards.splice(TUT.on ? oppHandCards.indexOf(manaable[0]) : pick ? oppHandCards.indexOf(pick) : oppHandCards.indexOf(manaable[Math.floor(Math.random() * manaable.length)]), 1)[0];
      oppHandN = oppHandCards.length;
      renderOppHand(oppHandN);
      oppMana.push({ card, tapped: false, locked: false });
      renderOppMana();
      await pause(600);
      }
    }
    if (!TUT.on && oppMana.length > 1 && oppEther < ETHER_MAX && (!cpuGame || oppAnimaHome) && (smart ? oppMana.length >= 5 + oppEther : Math.random() < 0.35)) {   // たまにマナをエーテルへ(むずかしいは、マナに余裕があればいつも)
      oppMana.pop();
      oppEther++;
      renderOppMana();
      renderEther(undefined, oppEther - 1);
      await pause(800);
    }

    if (cpuGame && !TUT.on && cpuTier() >= 2) await cpuMoveLine(pause);   // ふつう以上: スタンドフェイズに、ラインを1枚だけ移動する

    // メインフェイズ: 払えるコストのカードを召喚する
    turn.oppPhase = 'main'; updatePhaseUI();
    await S(phaseCutIn('main', true));
    await pause(500);
    if (brain) await cpuMain(S, pause, smart, expert);
    else for (;;) {
      const free = oppMana.filter(m => !m.tapped && !m.locked && !m.cursed);
      const slot = ['attack', 'standby'].map(z => ({ zone: z, index: oppField[z].indexOf(null) })).find(s => s.index >= 0);
      const options = oppHandCards.filter(c => cardCost(c) <= free.length && !isCastCard(c) && !isWeapon(c) && getCardType(c) === 'normal');   // スペル・サポート・ウェポン・エースは、ユニットとして場に出さない
      if (!slot || !options.length) break;
      const card = cpuGame && cpuTier() >= 2 ? options.slice().sort((a, b) => cardCost(b) - cardCost(a))[0] : options[TUT.on ? 0 : Math.floor(Math.random() * options.length)];
      free.slice(0, cardCost(card)).forEach(m => { m.tapped = true; m.locked = true; });   // コストぶんのマナを横向きにして暗くする
      renderOppMana();
      await pause(500);
      oppHandCards.splice(oppHandCards.indexOf(card), 1);
      oppHandN = oppHandCards.length;
      renderOppHand(oppHandN);
      oppField[slot.zone][slot.index] = { card, rested: false, sick: !hasKw(card, 'effect_haste') };
      renderOppField({ zone: slot.zone, index: slot.index });
      await S(onEnter('opp', card, pause));
      await pause(1000);
    }

    // アタックフェイズ: スタンド状態のユニットで、こちらのライフへアタック
    turn.oppPhase = 'attack'; updatePhaseUI();
    await S(phaseCutIn('attack', true));
    await pause(500);
    const lifePanel = document.getElementById('bfLife').closest('.bf-life');   // こちら(自分)のライフ
    const order = oppField.attack.map((_, i) => i);
    if (smart || mid) order.sort((a, b) => (oppField.attack[b] ? entryAtk(oppField.attack[b]) : 0) - (oppField.attack[a] ? entryAtk(oppField.attack[a]) : 0));   // むずかしい: 強いユニットから順にアタック
    for (const i of order) {            // アタックできるのは、アタックラインのユニットだけ
      const entry = oppField.attack[i];
      if (!entry || entry.rested || entry.sick || entry.cursed) continue;
      if (cpuLevelNo() === 1 && Math.random() < 0.35) continue;   // Lv.1は、ときどきアタックしない
      const box = document.getElementById('oppAttack');
      let el = box.children[i];
      // こちらの挑発・守護: 挑発がいればそのユニットだけ、守護がいればライフ以外(ユニット)を攻撃する
      const taunts = tauntsOf('own');
      const guarded = lineHas('own', 'effect_guard');
      const units = (hasKw(entry.card, 'effect_snipe') ? ['attack', 'standby'] : ['attack']).flatMap(z => field[z]).filter(Boolean);
      let unitTarget = taunts.length ? taunts[Math.floor(Math.random() * taunts.length)] : guarded && units.length ? units[Math.floor(Math.random() * units.length)] : null;
      if (smart || (mid && Math.random() < 0.75)) { const pk = cpuPickAttack(entry); if (pk.skip) continue; unitTarget = pk.target; }
      else if (!unitTarget && (taunts.length || guarded)) continue;
      const ig = !!entry.card.ignoreFoeAbilities;   // 狂愛イリス: 常に相手の能力を受けない
      const targetEl = unitTarget ? fieldEl('own', unitTarget) : lifePanel;
      attackNegated = false;
      if (!ig && chainSet && await offerChain(S, entry.card.name, unitTarget ? '「' + unitTarget.card.name + '」' : 'ライフ')) {
        if (attackNegated) {   // アタックの無効化: アタックしたユニットは、アタックしたあとのレスト状態になる
          attackNegated = false;
          entry.rested = true; el.classList.add('rested');
          flashNote('チェーンで、相手のアタックを無効化しました');
          await pause(500);
          continue;
        }
        if (!oppField.attack.includes(entry)) continue;   // チェーンの効果でアタックしたユニットがいなくなったら、アタックは止まる
      }
      await S(lunge(el, targetEl));
      entry.rested = true;
      el.classList.add('rested');
      if (unitTarget) await S(resolveCombat({ side: 'opp', entry }, { side: 'own', entry: unitTarget }, ig));
      else await S(resolveAttackOnOwn(entry, run));
      await pause(500);
    }

    // エンドフェイズ
    turn.oppPhase = 'end'; updatePhaseUI();
    oppHandCards.forEach(c => { if (c.sealed > 0) c.sealed--; });   // 封印されたエースは、エンドフェイズごとに1ターン進む
    await S(phaseCutIn('end', true));
    await S(endPhaseEffects('opp', S));
    await pause(700);
    turn.oppPhase = null;
    for (let i = oppMana.length - 1; i >= 0; i--) if (oppMana[i].quick) cardToGrave('opp', oppMana.splice(i, 1)[0].card);   // クイックチャージのマナは、ターン終了で墓地へ
    ['attack', 'standby'].forEach(z => oppField[z].forEach(e => { if (e) e.atkTurnBoost = 0; }));
    renderOppMana();
    ['attack', 'standby'].forEach(z => oppField[z].forEach(e => { if (e) { e.moveLock = false; e.cursed = false; } }));   // 禁則の足枷・呪縛は、相手のターン終了で解ける
    oppMana.forEach(m => { m.cursed = false; });
    renderOppField();
    updatePhaseUI();
    tutEvent('oppend');
  }
  async function turnLoop(S, iAmFirst) {
    turn.started = true;
    let myTurn = iAmFirst, myNo = 0, oppNo = 0;
    for (;;) {
      if (myTurn) { myNo++; await myTurnFlow(S, iAmFirst && myNo === 1); }   // 先攻1ターン目だけ、ドローできない
      else { oppNo++; if (pvp) await remoteTurnFlow(S); else await oppTurnFlow(S, !iAmFirst && oppNo === 1); }
      myTurn = !myTurn;
    }
  }

  // スリーブ: 自分のカードの背面を、編成に設定したスリーブにする(なし・見つからないときは、いつもの背面)
  function applySleeve(id) {
    const stage = document.getElementById('battleStage');
    const s = id && SLEEVES.find(x => x.id === id);
    if (s) stage.style.setProperty('--card-back-bg', 'url("' + new URL(s.image, document.baseURI).href + '") center/100% 100% no-repeat');   // CSS の中の url は CSS ファイルからの位置になるので、絶対の場所にする
    else stage.style.removeProperty('--card-back-bg');
  }
  function closePauseSafe() { ['bfPauseModal', 'bfDeckModal'].forEach(id => { const e = document.getElementById(id); if (e) e.classList.add('hidden'); }); }
  function openBattle() {
    clearShattered();
    screen.classList.remove('pvp-mode');
    screen.classList.remove('cpu-mode'); closePauseSafe();
    applySleeve(null);
    tutStop(); TUT.on = false; screen.classList.remove('tutorial-mode');
    runId++;
    gameActive = false;
    turn.started = false; turn.my = false; turn.phase = null; nextResolve = null;
    ether = 0; etherCards = []; renderEther();
    hideOverlay();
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
    animaHome = true; testDestroy = false; refreshOwnAnima();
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
    pvpClose();
    clearShattered();
    screen.classList.remove('cpu-mode'); closePauseSafe();
    tutStop(); TUT.on = false; screen.classList.remove('tutorial-mode');
    runId++;               // 動いている開始の流れがあれば止める
    nextResolve = null;
    hideOverlay();
    document.querySelectorAll('#battleStage .bf-fly').forEach(e => e.remove());
    busy = false;
    updateDevButtons();
    screen.classList.add('hidden');
    if (window.refreshMissionBadge) setTimeout(window.refreshMissionBadge, 800);   // 記録の書き込みを少し待ってから、ミッションの赤い丸を更新
  }

  window.startTutorialBattle = () => { openBattle(); startGame({ tutorial: true }); };
  // CPU戦: cfg = { level, cpuDeck('random'か、CPU_DECKS の id), myIds(自分の編成のカードid) }
  window.startCpuBattle = (cfg) => {
    clearShattered();
    const level = CPU_LEVELS.find(l => l.id === cfg.level) || CPU_LEVELS[2];
    const decks = cfg.cpuDeck === 'random' ? CPU_DECKS : CPU_DECKS.filter(d => d.id === cfg.cpuDeck);   // ランダム: CPUのデッキから、強さに関係なく選ぶ
    const deck = (decks.length ? decks : CPU_DECKS)[Math.floor(Math.random() * (decks.length || CPU_DECKS.length))];
    const oppIds = [];
    Object.keys(deck.cards).forEach(id => { for (let i = 0; i < deck.cards[id]; i++) oppIds.push(id); });
    if (cfg.oppIds && cfg.oppIds.length) { oppIds.length = 0; cfg.oppIds.forEach(id => oppIds.push(id)); }   // 貸し出された編成
    openBattle();
    screen.classList.add('cpu-mode');
    applySleeve(cfg.sleeve);
    startGame({ cpu: { level: level.id, levelName: level.name, reward: level.reward, myIds: cfg.myIds, oppIds, cfg } });
  };
  document.getElementById('testBattleButton').addEventListener('click', openBattle);
  document.getElementById('exitBattle').addEventListener('click', closeBattle);
  // 対戦中のメニュー(歯車): デッキ確認 / 続ける / 降参
  const $b = (id) => document.getElementById(id);
  const closePause = () => { $b('bfPauseModal').classList.add('hidden'); $b('bfDeckModal').classList.add('hidden'); };
  $b('bfGear').addEventListener('click', () => { if ((cpuGame || pvp) && gameActive && !matchOver) $b('bfPauseModal').classList.remove('hidden'); });
  $b('bfPauseClose').addEventListener('click', closePause);
  $b('bfPauseModal').addEventListener('click', (event) => { if (event.target.id === 'bfPauseModal') closePause(); });
  $b('bfDeckClose').addEventListener('click', () => $b('bfDeckModal').classList.add('hidden'));
  $b('bfPauseDeck').addEventListener('click', () => {
    // 編成画面の左側と同じ見た目で、自分のデッキの中身を見るだけ(変更はできない)
    const cards = ((cpuGame && cpuGame.myIds) || (pvp && pvp.myIds) || []).map(id => CARDS.find(c => c.id === id)).filter(Boolean);
    const ace = cards.find(c => getCardType(c) === 'ace'), anima = cards.find(c => getCardType(c) === 'anima');
    const normals = cards.filter(c => getCardType(c) === 'normal').sort((a, b) => a.number - b.number);
    const slot = (card, label, special) => {
      const s = document.createElement('div');
      s.className = 'deck-slot' + (special ? ' special' : '') + (card ? ' filled' : '');
      const f = document.createElement('div');
      f.className = 'deck-slot-frame';
      f.textContent = card ? card.number : label;
      if (card && card.image) { f.textContent = ''; applyCardArt(f, card, true); }   // 絵があるカードは、絵を表示する
      if (card) { paintCard(f, card); f.addEventListener('click', () => openCardZoom(card)); }
      const n = document.createElement('div');
      n.className = 'deck-slot-name';
      n.textContent = card ? card.name : '';
      s.append(f, n);
      return s;
    };
    const area = $b('bfDeckArea');
    area.textContent = '';
    const top = document.createElement('div');
    top.className = 'deck-top-row';
    const title = document.createElement('div');
    title.className = 'deck-title';
    title.textContent = 'デッキ確認';
    const count = document.createElement('small');
    count.textContent = cards.length + '枚';
    title.appendChild(count);
    top.append(slot(ace, 'エース\nスペック', true), slot(anima, 'アニマ', true), title);
    const grid = document.createElement('div');
    grid.className = 'deck-grid';
    normals.forEach(c => grid.appendChild(slot(c, '通常', false)));
    area.append(top, grid);
    $b('bfDeckModal').classList.remove('hidden');
  });
  $b('bfPauseSurrender').addEventListener('click', async () => {
    if ((!cpuGame && !pvp) || !gameActive || matchOver) return;
    const ok = await askDialog('降参しますか?\n負けになります。', '降参する', 'やめる');
    if (!ok || !gameActive || matchOver) return;
    closePause();
    endGame(false);
  });
  document.getElementById('devShuffle').addEventListener('click', shuffleDeck);
  document.getElementById('bfDeckZone').addEventListener('click', drawCard);   // ドローできるときは、山札に触れると1枚引く
  document.getElementById('devStart').addEventListener('click', () => startGame());
  document.getElementById('bfPhaseNext').addEventListener('click', () => {
    if (!nextResolve || document.getElementById('bfPhaseNext').disabled) return;
    const go = nextResolve;
    nextResolve = null;
    go();
  });
  document.getElementById('bfGravePile').closest('.bf-grave').addEventListener('click', openGrave);   // 見られるのは自分の墓地だけ(相手の墓地は見られない)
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
    if (event.key !== 'Escape' || screen.classList.contains('hidden') || zoomWasOpen || pvp) return;
    if (!document.getElementById('graveModal').classList.contains('hidden')) closeGrave();
    else closeBattle();
  });
})();

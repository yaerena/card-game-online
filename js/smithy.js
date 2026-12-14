// =====================================================
// 鍛冶屋ミニゲーム専用ファイル(ロジック)
// 他システム(battle / lobby / cards / firebase)のファイルとは分けて、
// 鍛冶屋に関する処理はすべてここ(と smithy-ui.js / smithy.html / smithy.css)に書く。
// ※index.html・lobby・room からは読み込んでいないので、既存の動作には影響しません。
// =====================================================

const Smithy = (() => {
  // ---- 状態 ----
  const state = {
    gems: 0,             // 通貨:夢晶石(購入で消費、販売で獲得)
    level: 1,            // 鍛冶レベル
    exp: 0,              // 制作するたびに増える経験値
    skillPoints: 0,      // レベルアップで得て、鍛冶スキルを伸ばすのに使う
    skills: { steady: 0 }, // steady=手の安定(狙いゾーンが広がる)
    unlockedRecipes: [], // ショップで解放した部品レシピ
    shopSize: 1,         // 店の広さ(夢晶石で拡張)
  };

  const SKILL_MAX = 10;

  // ---- 経験値・レベル ----
  function expToNext(level) {
    return 100 + (level - 1) * 50; // 仮の式。あとで調整する
  }

  // 経験値を足して、上がったレベル数を返す
  function addExp(amount) {
    let gained = 0;
    state.exp += amount;
    while (state.exp >= expToNext(state.level)) {
      state.exp -= expToNext(state.level);
      state.level += 1;
      state.skillPoints += 1;
      gained += 1;
    }
    return gained;
  }

  // ---- スキル ----
  function upgradeSkill(name) {
    if (!(name in state.skills)) return false;
    if (state.skillPoints < 1 || state.skills[name] >= SKILL_MAX) return false;
    state.skillPoints -= 1;
    state.skills[name] += 1;
    return true;
  }

  // ---- 通貨 ----
  function addGems(amount) {
    state.gems += amount;
  }

  function spendGems(amount) {
    if (state.gems < amount) return false;
    state.gems -= amount;
    return true;
  }

  // =====================================================
  // 制作ミニゲーム(タイミング操作)
  // バーの上を行き来するカーソルが、狙いゾーンの中にあるときに叩く。
  // 叩く回数ぶんの得点の平均が「品質」(0〜100)になる。
  // =====================================================
  const HITS_PER_CRAFT = 5;

  const GRADES = [
    { min: 90, name: 'S', label: '傑作' },
    { min: 75, name: 'A', label: '上質' },
    { min: 55, name: 'B', label: '良品' },
    { min: 30, name: 'C', label: '並' },
    { min: 0,  name: 'D', label: '粗悪' },
  ];

  function gradeOf(quality) {
    return GRADES.find((g) => quality >= g.min);
  }

  // 狙いゾーンの半分の幅(0〜1の割合)。手の安定で広がる
  function zoneHalfWidth() {
    return Math.min(0.2, 0.06 + state.skills.steady * 0.015);
  }

  // ゾーンの中心からのずれ d で判定する
  function judge(d, halfWidth) {
    if (d <= halfWidth * 0.35) return { score: 100, text: '完璧!' };
    if (d <= halfWidth)        return { score: 75,  text: '良い' };
    if (d <= halfWidth * 2.2)  return { score: 40,  text: '惜しい' };
    return { score: 10, text: '失敗' };
  }

  // handlers: onFrame(info) / onHit(info) / onFinish(result)
  function createTimingGame(handlers = {}) {
    const h = Object.assign({ onFrame() {}, onHit() {}, onFinish() {} }, handlers);
    let running = false;
    let raf = 0;
    let last = 0;
    let pos = 0;
    let dir = 1;
    let speed = 0;
    let center = 0.5;
    let hitIndex = 0;
    let scores = [];

    function newRound() {
      center = 0.25 + Math.random() * 0.5;   // ゾーンは毎回ランダムな位置
      speed = 0.8 + hitIndex * 0.15;         // 叩くたびに少しずつ速くなる
    }

    function frame(now) {
      if (!running) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      pos += dir * speed * dt;
      if (pos >= 1) { pos = 1; dir = -1; }
      else if (pos <= 0) { pos = 0; dir = 1; }
      h.onFrame({ pos, center, halfWidth: zoneHalfWidth(), hitIndex, total: HITS_PER_CRAFT });
      raf = requestAnimationFrame(frame);
    }

    function start() {
      cancelAnimationFrame(raf);
      pos = 0; dir = 1; hitIndex = 0; scores = [];
      newRound();
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function finish() {
      running = false;
      cancelAnimationFrame(raf);
      const quality = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      const grade = gradeOf(quality);
      const gainedExp = Math.round(20 + quality * 0.3);
      const levelsGained = addExp(gainedExp);
      h.onFinish({ quality, grade, gainedExp, levelsGained, scores: scores.slice() });
    }

    // 叩く(ボタン・スペースキー・タップから呼ぶ)
    function strike() {
      if (!running) return null;
      const result = judge(Math.abs(pos - center), zoneHalfWidth());
      scores.push(result.score);
      hitIndex += 1;
      h.onHit({ score: result.score, text: result.text, index: hitIndex, total: HITS_PER_CRAFT });
      if (hitIndex >= HITS_PER_CRAFT) finish();
      else newRound();
      return result;
    }

    return { start, strike, isRunning: () => running };
  }

  // ---- 今後ここに作る予定の処理 ----
  // ・素材購入 / 部品レシピ解放(鍛冶屋専用ショップ)
  // ・NPCが自動判断で商品を買っていくシステム
  // ・店の拡張(夢晶石で購入)

  return {
    state, SKILL_MAX, HITS_PER_CRAFT,
    expToNext, addExp, upgradeSkill, addGems, spendGems,
    createTimingGame,
  };
})();

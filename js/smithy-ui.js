// 鍛冶屋ミニゲームの画面まわり(smithy.html 専用)
(() => {
  const $ = (id) => document.getElementById(id);
  const el = {
    zone: $('zone'), cursor: $('cursor'), hit: $('hit-btn'), start: $('start-btn'),
    progress: $('progress'), log: $('log'), result: $('result'),
    lv: $('st-level'), exp: $('st-exp'), sp: $('st-sp'), gems: $('st-gems'),
    steady: $('st-steady'), upgrade: $('upgrade-btn'),
  };

  function renderStatus() {
    const s = Smithy.state;
    el.lv.textContent = s.level;
    el.exp.textContent = s.exp + ' / ' + Smithy.expToNext(s.level);
    el.sp.textContent = s.skillPoints;
    el.gems.textContent = s.gems;
    el.steady.textContent = s.skills.steady + ' / ' + Smithy.SKILL_MAX;
    el.upgrade.disabled = s.skillPoints < 1 || s.skills.steady >= Smithy.SKILL_MAX;
  }

  function addLog(text) {
    const li = document.createElement('li');
    li.textContent = text;
    el.log.prepend(li);
  }

  const game = Smithy.createTimingGame({
    onFrame(f) {
      el.cursor.style.left = f.pos * 100 + '%';
      el.zone.style.left = (f.center - f.halfWidth) * 100 + '%';
      el.zone.style.width = f.halfWidth * 2 * 100 + '%';
      el.progress.textContent = (f.hitIndex + 1) + ' / ' + f.total + ' 打目';
    },
    onHit(r) {
      addLog(r.index + '打目: ' + r.text + '(' + r.score + '点)');
    },
    onFinish(r) {
      el.hit.disabled = true;
      el.start.disabled = false;
      el.start.textContent = 'もう一度つくる';
      el.progress.textContent = '完成!';
      let msg = '品質 ' + r.quality + ' / ランク ' + r.grade.name + '(' + r.grade.label + ')  経験値 +' + r.gainedExp;
      if (r.levelsGained > 0) msg += '  鍛冶レベルが上がった!(スキルポイント +' + r.levelsGained + ')';
      el.result.textContent = msg;
      renderStatus();
    },
  });

  function strike() { game.strike(); }

  el.start.addEventListener('click', () => {
    el.log.textContent = '';
    el.result.textContent = '';
    el.start.disabled = true;
    el.hit.disabled = false;
    game.start();
  });

  el.hit.addEventListener('pointerdown', (e) => { e.preventDefault(); strike(); });

  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && game.isRunning()) { e.preventDefault(); strike(); }
  });

  el.upgrade.addEventListener('click', () => {
    if (Smithy.upgradeSkill('steady')) renderStatus();
  });

  renderStatus();
})();

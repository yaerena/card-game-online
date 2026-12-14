// =====================================================
// 鍛冶屋ミニゲーム専用ファイル
// 他システム(battle / lobby / cards / firebase)のファイルとは分けて、
// 鍛冶屋に関する処理はすべてこのファイルに書く。
// ※現在はどのHTMLからも読み込んでいないため、既存の動作には影響しません。
// =====================================================

const Smithy = (() => {
  // ---- 状態 ----
  const state = {
    gems: 0,          // 通貨:夢晶石(購入で消費、販売で獲得)
    level: 1,         // 鍛冶レベル
    exp: 0,           // 制作するたびに増える経験値
    skillPoints: 0,   // レベルアップで得て、鍛冶スキルを伸ばすのに使う
    unlockedRecipes: [], // ショップで解放した部品レシピ
    shopSize: 1,      // 店の広さ(夢晶石で拡張)
  };

  // ---- 経験値・レベル ----
  function expToNext(level) {
    return 100 + (level - 1) * 50; // 仮の式。あとで調整する
  }

  function addExp(amount) {
    state.exp += amount;
    while (state.exp >= expToNext(state.level)) {
      state.exp -= expToNext(state.level);
      state.level += 1;
      state.skillPoints += 1;
    }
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

  // ---- 今後ここに作る予定の処理 ----
  // ・素材購入 / 部品レシピ解放(鍛冶屋専用ショップ)
  // ・制作ミニゲーム(タイミング操作などで品質を決める)
  // ・NPCが自動判断で商品を買っていくシステム
  // ・店の拡張(夢晶石で購入)

  return { state, expToNext, addExp, addGems, spendGems };
})();

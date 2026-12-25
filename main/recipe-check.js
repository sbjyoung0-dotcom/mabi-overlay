'use strict';

// 재료마다 몇 개 필요하고 몇 개 있는지.
// CLI의 Owned는 가방에 든 것만 센다. 게임은 개인 창고와 공용 창고의 재료도 가져다 쓰므로
// 셋을 합쳐야 정말 모자란 재료를 찾을 수 있다(실제 레시피 1,928건에서 게임 판정과 모두 일치).
// owned: Map(이름 → 가방 + 개인 창고 + 공용 창고 개수). 거기 없는 이름(재화 등)은 Owned를 쓴다.
function countIngredients({ ingredients, times = 1, owned = new Map() }) {
  const rows = new Map();
  for (const i of ingredients || []) {
    const name = i.DisplayName;
    const row = rows.get(name) || { name, need: 0, have: Math.max(i.Owned || 0, owned.get(name) || 0) };
    row.need += (i.Required || 0) * times;
    rows.set(name, row);
  }
  return [...rows.values()].map((r) => ({ ...r, enough: r.have >= r.need }));
}

module.exports = { countIngredients };

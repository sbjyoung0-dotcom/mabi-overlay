'use strict';
const { loadItems } = require('./choices');
const { countIngredients } = require('./recipe-check');
const { groupOf } = require('../shared/market-groups');

// 재료나 돈으로는 풀 수 없는 까닭. 이 캐릭터로는 만들 수 없지만 계산은 보여준다.
const LEVEL_REASONS = ['insufficient_living_skill_level', 'insufficient_facility_level', 'insufficient_decor_score'];

// 혹한·서리·해연 장비를 만들어 팔 때의 계산 재료. 계산은 shared/profit.js가 한다.
function createProfitService({ read, priceBook, itemService, market }) {
  async function list() {
    const book = await priceBook.load();
    if (!book.ok) return { ...book, rows: [] };
    const recipes = await loadItems(read, 'craft');
    if (!recipes.ok) return { ...recipes, rows: [] };
    await itemService.refresh();
    const owned = itemService.ownedTotals();

    const rows = [];
    for (const r of recipes.items) {
      const group = groupOf(r.DisplayName);
      if (!group || !group.gear) continue;
      rows.push({
        name: r.DisplayName, group: group.key, variant: r.Variant ?? null,
        price: priceBook.priceOf(r.DisplayName), seen: market.seen(r.DisplayName),
        made: r.ProducedPerCraft || 1, successRate: r.SuccessRate ?? 100, criticalRate: r.CriticalSuccessRate || 0,
        blocked: LEVEL_REASONS.includes(r.Reason) ? r.Reason : null,
        ingredients: countIngredients({ ingredients: r.Ingredients, owned }).map(({ name, need, have }) => ({ name, need, have, price: priceBook.priceOf(name) })),
      });
    }
    return { ok: true, at: book.at, rows };
  }
  return { list };
}

module.exports = { createProfitService };

'use strict';
const { countIngredients } = require('./recipe-check');
const { loadItems, isReady, reasonOf } = require('./choices');
const { PER_GATHER, clampAmount, wingsFor } = require('../shared/job-kinds');

// 시작하기 전에 확인 창에 보여줄 것을 한 번에 모은다:
// 날개를 몇 개 쓰는지, 몇 개가 나오는지, 지금 할 수 있는지, 모자란 재료는 누가 갖고 있는지.
function createStartCheck({ read, getStatus, itemService, priceBook }) {
  // 모자란 재료를 직접 모으거나 맡겨서 만들 수 있으면, 무엇을 얼마나 하면 되는지
  async function waysToGet(rows) {
    const readyIn = async (kind) => { const r = await loadItems(read, kind); return r.ok ? r.items.filter((x) => isReady(kind, x)) : []; };
    const gatherable = await readyIn('gather');
    const alterable = await readyIn('alter');
    return new Map(rows.map(({ name, need, have }) => {
      if (gatherable.some((x) => x.DisplayName === name)) return [name, { kind: 'gather', amount: clampAmount('gather', Math.ceil((need - have) / PER_GATHER)) }];
      const work = alterable.find((x) => x.DisplayName === name);
      return [name, work ? { kind: 'alter', amount: clampAmount('alter', Math.ceil((need - have) / (work.ProducedPerWork || 1))) } : null];
    }));
  }

  async function addIngredients(plan, ingredients, times) {
    await itemService.refresh();
    const rows = countIngredients({ ingredients, times, owned: itemService.ownedTotals() });
    const short = rows.filter((r) => !r.enough);
    if (short.length === 0) return { ...plan, ingredients: rows };
    // 모자란 재료를 구하는 네 가지 길: 다른 캐릭터에게 있는지, 사면 얼마인지, 모으거나 맡길 수 있는지
    const located = await itemService.locate(short.map((r) => r.name));
    await priceBook.load();
    const ways = await waysToGet(short);
    return {
      ...plan,
      notice: plan.notice || 'not_enough_ingredient',
      ingredients: rows.map((r) => (r.enough ? r : { ...r, holders: located.found[r.name] || [], price: priceBook.priceOf(r.name), way: ways.get(r.name) })),
      knownCharacters: located.characterCount,
      currentUnknown: located.currentUnknown,
    };
  }

  // amount: 채집은 100개씩 몇 번, 가공은 몇 칸, 제작은 몇 번
  return async function check({ kind, displayName, variant = null, amount }) {
    const plan = {
      kind, displayName, variant, amount,
      cost: wingsFor(kind, amount),
      wings: null, yields: [], notice: null, canTry: true, ingredients: [],
    };
    const list = await loadItems(read, kind);
    if (!list.ok) return { ...plan, notice: list.reason, canTry: false };
    const status = await getStatus();
    plan.wings = status ? status.wings : null;

    const sameName = list.items.filter((x) => x.DisplayName === displayName);
    const matches = variant == null ? sameName : sameName.filter((x) => x.Variant === variant);
    if (matches.length === 0) return { ...plan, notice: 'not_listed' };
    if (kind === 'craft' && matches.length > 1) return { ...plan, notice: 'ambiguous_recipe', canTry: false };

    // 이름이 같은 가공이 여럿이면 하나라도 할 수 있을 때 할 수 있는 것으로 본다.
    const item = matches.find((x) => isReady(kind, x)) || matches[0];
    plan.notice = reasonOf(kind, item);
    if (kind === 'gather') return plan;
    plan.yields = [...new Set(matches.map((x) => x.ProducedPerWork ?? x.ProducedPerCraft).filter(Boolean))];
    if (kind === 'alter') return item.MissingIngredients ? addIngredients(plan, item.MissingIngredients, 1) : plan;
    plan.successRate = item.SuccessRate ?? null;
    plan.criticalRate = item.CriticalSuccessRate ?? null;
    return addIngredients(plan, item.Ingredients, amount);
  };
}

module.exports = { createStartCheck };

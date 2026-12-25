'use strict';
const { failure, listOf } = require('./reader');

const COMMAND = { gather: 'get_gatherable_items', alter: 'get_alterable_items', craft: 'get_craftable_items' };

const READY_KEY = { gather: 'ToolOk', alter: 'Alterable', craft: 'Craftable' };
const isReady = (kind, item) => item[READY_KEY[kind]] !== false;
const reasonOf = (kind, item) => (isReady(kind, item) ? null : item.Reason || (kind === 'gather' ? 'tool_missing' : 'not_available'));

async function loadItems(read, kind) {
  const r = await read(COMMAND[kind]);
  if (!r.ok) return r;
  if (kind === 'craft' && r.body && r.body.craftingUnlocked === false) return failure('crafting_locked');
  return { ok: true, items: listOf(r.body) };
}

// 고를 수 있는 것 한 줄씩. 같은 이름이라도 제작은 variant로 구분되므로 따로 보여준다.
// 가공은 CLI에 고르는 방법이 없다 → 한 줄로 합치고, 나올 수 있는 개수(yields)를 모두 적는다.
function toChoices(kind, items) {
  const rows = new Map();
  for (const item of items) {
    const variant = item.Variant ?? null;
    const key = kind === 'craft' ? `${item.DisplayName}\u0000${variant}` : item.DisplayName;
    const row = rows.get(key) || { name: item.DisplayName, variant, yields: [], ready: false, reason: null, ingredients: [] };
    const made = item.ProducedPerWork ?? item.ProducedPerCraft;
    if (made && !row.yields.includes(made)) row.yields.push(made);
    row.ready = row.ready || isReady(kind, item);
    row.reason = row.ready ? null : row.reason || reasonOf(kind, item);
    if (kind === 'craft') row.ingredients = (item.Ingredients || []).map((i) => ({ name: i.DisplayName, need: i.Required }));
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => b.ready - a.ready); // 지금 할 수 있는 것 먼저, 그 안에서는 게임 순서
}

function createChoices({ read }) {
  return async function choices({ kind }) {
    const r = await loadItems(read, kind);
    return r.ok ? { ok: true, rows: toChoices(kind, r.items) } : { ...r, rows: [] };
  };
}

module.exports = { loadItems, isReady, reasonOf, toChoices, createChoices };

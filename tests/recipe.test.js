'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { countIngredients } = require('../main/recipe-check');
const { toChoices, createChoices } = require('../main/choices');
const { createStartCheck } = require('../main/start-check');
const { createFakeGame } = require('./helpers/fake-game');
const { createFakePrices } = require('./helpers/fake-prices');

const ing = (DisplayName, Required, Owned) => ({ DisplayName, Required, Owned });

test('countIngredients: 창고에 있는 재료도 센다 (Owned는 가방만)', () => {
  const rows = countIngredients({ ingredients: [ing('철괴', 10, 0), ing('못', 5, 5)], owned: new Map([['철괴', 30], ['못', 5]]) });
  assert.deepEqual(rows, [{ name: '철괴', need: 10, have: 30, enough: true }, { name: '못', need: 5, have: 5, enough: true }]);
});

test('countIngredients: 여러 번 만들 때와 같은 재료가 두 번 나올 때', () => {
  const [row] = countIngredients({ ingredients: [ing('실', 2, 7), ing('실', 1, 7)], times: 3 });
  assert.deepEqual(row, { name: '실', need: 9, have: 7, enough: false });
});

test('countIngredients: 아이템 목록에 없는 재화는 Owned를 쓴다', () => {
  assert.equal(countIngredients({ ingredients: [ing('정령의 흔적', 40, 687522)] })[0].enough, true);
});

test('toChoices: 이름이 같은 가공은 한 줄로 합치고 나올 수 있는 개수를 모두 적는다', () => {
  const rows = toChoices('alter', [
    { DisplayName: '타르', Alterable: false, ProducedPerWork: 5, Reason: 'not_enough_ingredient' },
    { DisplayName: '가죽', Alterable: false, ProducedPerWork: 50, Reason: 'not_enough_ingredient' },
    { DisplayName: '가죽', Alterable: true, ProducedPerWork: 3 },
  ]);
  assert.deepEqual(rows.map((r) => [r.name, r.yields, r.ready, r.reason]), [
    ['가죽', [50, 3], true, null],                    // 할 수 있는 것이 먼저
    ['타르', [5], false, 'not_enough_ingredient'],
  ]);
});

test('toChoices: 이름이 같은 제작은 variant마다 한 줄, 재료로 구분할 수 있다', () => {
  const rows = toChoices('craft', [
    { DisplayName: '저주 해제 물약', Variant: 1, Craftable: true, ProducedPerCraft: 3, Ingredients: [ing('성수', 3, 9)] },
    { DisplayName: '저주 해제 물약', Variant: 2, Craftable: true, ProducedPerCraft: 3, Ingredients: [ing('항마석', 6, 9)] },
  ]);
  assert.deepEqual(rows.map((r) => [r.variant, r.ingredients]), [[1, [{ name: '성수', need: 3 }]], [2, [{ name: '항마석', need: 6 }]]]);
});

test('toChoices: 도구가 없으면 할 수 없는 채집', () => {
  assert.deepEqual(toChoices('gather', [{ DisplayName: '통나무', ToolOk: false }])[0].reason, 'tool_missing');
});

test('choices: 제작이 아직 열리지 않았으면 이유를 알려준다', async () => {
  const { read } = createFakeGame({ get_craftable_items: { craftingUnlocked: false, items: [] } });
  const r = await createChoices({ read })({ kind: 'craft' });
  assert.deepEqual([r.ok, r.reason, r.rows], [false, 'crafting_locked', []]);
});

function checker(answers, { wings = 100, owned = {}, found = {} } = {}) {
  const game = createFakeGame(answers);
  const itemService = {
    refresh: async () => {},
    ownedTotals: () => new Map(Object.entries(owned)),
    locate: async (names) => ({ found: Object.fromEntries(names.map((n) => [n, found[n] || []])), characterCount: 1, currentUnknown: false }),
  };
  return createStartCheck({ read: game.read, getStatus: async () => ({ wings }), itemService, priceBook: createFakePrices({ 석탄: 7 }) });
}

const CRAFT = { craftingUnlocked: true, items: [
  { DisplayName: '못', Craftable: true, ProducedPerCraft: 10, SuccessRate: 100, CriticalSuccessRate: 20, Ingredients: [ing('철괴', 2, 0)] },
  { DisplayName: '붕대', Variant: 1, Craftable: true, ProducedPerCraft: 1, Ingredients: [ing('옷감', 1, 1)] },
  { DisplayName: '붕대', Variant: 2, Craftable: false, Reason: 'not_enough_ingredient', ProducedPerCraft: 1, Ingredients: [ing('실크', 1, 0)] },
] };

test('check 채집: 날개는 한 번에 5개, 도구가 없으면 알려준다', async () => {
  const check = checker({ get_gatherable_items: { items: [{ DisplayName: '통나무', ToolOk: true }, { DisplayName: '철 광석', ToolOk: false }] } });
  const ok = await check({ kind: 'gather', displayName: '통나무', amount: 20 });
  assert.deepEqual([ok.cost, ok.wings, ok.notice, ok.canTry], [100, 100, null, true]);
  assert.equal((await check({ kind: 'gather', displayName: '철 광석', amount: 1 })).notice, 'tool_missing');
  assert.equal((await check({ kind: 'gather', displayName: '없는 것', amount: 1 })).notice, 'not_listed');
});

test('check 가공: 이름이 같은 것 중 하나라도 할 수 있으면 할 수 있다', async () => {
  const check = checker({ get_alterable_items: { items: [
    { DisplayName: '가죽', Alterable: false, Reason: 'not_enough_ingredient', ProducedPerWork: 50, MissingIngredients: [ing('생가죽', 150, 3)] },
    { DisplayName: '가죽', Alterable: true, ProducedPerWork: 3 },
  ] } });
  const r = await check({ kind: 'alter', displayName: '가죽', amount: 7 });
  assert.deepEqual([r.notice, r.cost, r.yields, r.ingredients], [null, 35, [50, 3], []]);
});

test('check 가공: 재료가 모자라면 누가 갖고 있는지와 사면 얼마인지까지 알려준다', async () => {
  const check = checker(
    { get_alterable_items: { items: [{ DisplayName: '타르', Alterable: false, Reason: 'not_enough_ingredient', ProducedPerWork: 5, MissingIngredients: [ing('석탄', 20, 1)] }] } },
    { owned: { 석탄: 4 }, found: { 석탄: [{ label: '전사', subtotal: 30, savedAt: 1 }] } },
  );
  const r = await check({ kind: 'alter', displayName: '타르', amount: 1 });
  assert.equal(r.notice, 'not_enough_ingredient');
  assert.deepEqual(r.ingredients, [{ name: '석탄', need: 20, have: 4, enough: false, holders: [{ label: '전사', subtotal: 30, savedAt: 1 }], price: 7, way: null }]);
  assert.equal(r.canTry, true); // 판단이 틀릴 수도 있으니 해 보는 것은 막지 않는다
});

test('check: 모자란 재료를 모으거나 맡길 수 있으면 얼마나 하면 되는지 알려준다', async () => {
  const check = checker({
    get_craftable_items: { craftingUnlocked: true, items: [{ DisplayName: '활', Craftable: false, Ingredients: [ing('통나무', 250, 0), ing('철괴', 10, 0), ing('강철괴', 5, 0), ing('마력석', 3, 0)] }] },
    get_gatherable_items: { items: [{ DisplayName: '통나무', ToolOk: true }] },
    get_alterable_items: { items: [{ DisplayName: '철괴', Alterable: true, ProducedPerWork: 3 }, { DisplayName: '강철괴', Alterable: false, ProducedPerWork: 3 }] },
  });
  const r = await check({ kind: 'craft', displayName: '활', amount: 1 });
  assert.deepEqual(r.ingredients.map((i) => i.way), [{ kind: 'gather', amount: 3 }, { kind: 'alter', amount: 4 }, null, null]);
});

test('check 제작: 날개는 횟수와 상관없이 5개, 재료는 횟수만큼', async () => {
  const check = checker({ get_craftable_items: CRAFT }, { owned: { 철괴: 5 } });
  const two = await check({ kind: 'craft', displayName: '못', amount: 2 });
  assert.deepEqual([two.cost, two.notice, two.successRate, two.criticalRate], [5, null, 100, 20]);
  assert.deepEqual(two.ingredients, [{ name: '철괴', need: 4, have: 5, enough: true }]);
  const three = await check({ kind: 'craft', displayName: '못', amount: 3 });
  assert.equal(three.notice, 'not_enough_ingredient');
});

test('check 제작: 방법이 여러 개인데 고르지 않았으면 시작할 수 없다', async () => {
  const check = checker({ get_craftable_items: CRAFT });
  const none = await check({ kind: 'craft', displayName: '붕대', amount: 1 });
  assert.deepEqual([none.notice, none.canTry], ['ambiguous_recipe', false]);
  const second = await check({ kind: 'craft', displayName: '붕대', variant: 2, amount: 1 });
  assert.equal(second.ingredients[0].name, '실크');
});

test('check: 연결이 끊겼으면 시작할 수 없다', async () => {
  const check = checker({ get_gatherable_items: { exitCode: 5, body: { reason: 'game_off' } } });
  const r = await check({ kind: 'gather', displayName: '통나무', amount: 1 });
  assert.deepEqual([r.notice, r.canTry], ['game_off', false]);
});

'use strict';
const { groupOf } = require('../shared/market-groups');

const DETAIL_GAP_MS = 1100;      // 게임이 자세한 값을 1초에 하나씩만 알려준다
const DETAIL_FRESH_MS = 60_000;  // 이만큼은 다시 묻지 않고 아까 답을 쓴다

// 정해 둔 묶음(혹한·서리·해연 장비, 영혼석, 마력석)의 시세.
// 목록은 한꺼번에 오지만 평균 값은 하나씩 물어야 한다 → 화면이 보고 있는 것부터 detail로 채운다.
function createMarketService({ read, priceBook, itemService, store, now = Date.now, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  let nextDetailAt = 0;
  const seen = store.load(); // 이름 → 마지막으로 알아본 자세한 값 { at, lowest, highest, average, tiers }

  async function list() {
    const book = await priceBook.load();
    if (!book.ok) return { ...book, rows: [] };
    await itemService.refresh();
    const owned = itemService.ownedTotals();
    const rows = [];
    for (const [name, { category, price }] of book.items) {
      const group = groupOf(name);
      if (group) rows.push({ name, group: group.key, slot: group.gear ? category : null, price, have: owned.get(name) || 0, seen: seen.get(name) || null });
    }
    return { ok: true, at: book.at, rows };
  }

  async function ask(name, retried = false) {
    const delay = nextDetailAt - now();
    nextDetailAt = Math.max(now(), nextDetailAt) + DETAIL_GAP_MS;
    if (delay > 0) await wait(delay);
    // 룬을 새기지 않은 장비는 star: 0으로 콕 집어야 다른 등급과 섞이지 않는다
    const r = await read('get_market_price_detail', { displayName: name, ...(priceBook.isGear(name) ? { star: 0 } : {}) });
    if (r.reason !== 'rate_limited' || retried) return r;
    await wait((Number(r.body.retryAfterSeconds) || 1) * 1000 + 100);
    return ask(name, true);
  }

  async function detail(name) {
    const last = seen.get(name);
    if (last && now() - last.at < DETAIL_FRESH_MS) return { ok: true, name, ...last };
    await priceBook.load();
    const r = await ask(name);
    if (!r.ok) return { ...r, name };
    const b = r.body;
    const fresh = {
      at: now(),
      lowest: b.MinAskUnitPrice ?? null, highest: b.MaxAskUnitPrice ?? null, average: b.AverageUnitPrice ?? null,
      tiers: (b.PriceTiers || []).map((t) => ({ price: t.UnitPrice, count: t.Count })),
    };
    seen.set(name, fresh);
    store.save(seen);
    return { ok: true, name, ...fresh };
  }

  return { list, detail, seen: (name) => seen.get(name) || null };
}

module.exports = { createMarketService };

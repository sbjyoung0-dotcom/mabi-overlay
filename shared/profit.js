(function (root) {
  'use strict';
  const inNode = typeof module !== 'undefined' && module.exports;
  const { costOf } = inNode ? require('./market-math') : root.MarketMath;

  // 만들어 팔면 얼마가 남는지. 화면의 "만들면 이득"이 쓴다.
  const FEE_RATE = 0.15; // 거래소 수수료. 소수점은 올려서 뗀다.
  const feeOf = (total) => Math.ceil(total * FEE_RATE);

  // 파는 사람이 적으면 가장 싼 값이 터무니없이 높을 수 있다 → 요즘 평균과 비교해 낮은 쪽으로 계산한다.
  // average는 자세한 값을 알아보기 전에는 없다.
  const sellingPrice = ({ price, average }) => (average ? Math.min(price, average) : price);

  // 거래소에는 평균의 60%보다 싸게 올라온 물건이 거의 없다(2026-12-25에 본 212가지 중 2가지뿐, 58가지는 딱 60%).
  // 가장 싼 값이 그 바닥에 닿아 있으면, 그 값에도 안 팔려서 쌓여 있는 것으로 본다.
  const isStuck = ({ price, average }) => !!price && !!average && price <= average * 0.61;

  // 대성공하면 한 개가 더 나온다 → 여러 번 만들었을 때 평균 몇 개가 나오는지
  const averageCount = ({ made = 1, successRate, criticalRate }) => made * ((successRate ?? 100) / 100) + (criticalRate || 0) / 100;

  // 싼 것부터 살 때 드는 값. 거래소는 가장 싼 값 세 가지까지만 알려주므로, 그보다 많이 사면 마지막 값으로 어림한다(rough).
  function buyingCost({ price, tiers }, count) {
    if (!tiers || tiers.length === 0) return { cost: price * count, rough: false };
    const known = costOf(count, tiers);
    return { cost: known.cost + (count - known.covered) * tiers[tiers.length - 1].price, rough: !known.complete };
  }

  // recipe: { price, average, made, successRate, criticalRate, ingredients: [{ name, need, have, price, tiers? }] }
  // price가 null인 재료는 거래소에서 살 수 없다. 완성품을 파는 사람이 없으면 값을 몰라 null을 돌려준다.
  function profitOf(recipe, times = 1) {
    if (recipe.price == null) return null;
    const unit = sellingPrice(recipe);
    const count = averageCount(recipe) * times;
    const gross = Math.round(unit * count);
    const fee = feeOf(gross);
    let buy = 0;   // 모자라서 사야 하는 재료
    let give = 0;  // 가진 재료를 팔았다면 받았을 돈 — 공짜로 치면 재료를 그냥 파는 게 나은데도 이득처럼 보인다
    let rough = false;
    const lacking = []; // 살 수도 없고 모자란 재료
    for (const i of recipe.ingredients) {
      const need = i.need * times;
      const used = Math.min(need, i.have);
      if (i.price == null) {
        if (used < need) lacking.push({ name: i.name, short: need - used });
        continue;
      }
      const b = buyingCost(i, need - used);
      buy += b.cost;
      rough = rough || b.rough;
      give += i.price * used - feeOf(i.price * used);
    }
    return { unit, count, gross, fee, buy, give, rough, lacking, stuck: isStuck(recipe), profit: gross - fee - buy - give };
  }

  // 거래소에서 살 수 없는 재료로 몇 번까지 만들 수 있는지. 모두 살 수 있으면 null.
  function limitOf({ ingredients }) {
    const fixed = ingredients.filter((i) => i.price == null);
    return fixed.length ? Math.min(...fixed.map((i) => Math.floor(i.have / i.need))) : null;
  }

  const api = { FEE_RATE, feeOf, sellingPrice, isStuck, averageCount, buyingCost, profitOf, limitOf };
  if (inNode) module.exports = api;
  else root.Profit = api;
})(typeof window !== 'undefined' ? window : globalThis);

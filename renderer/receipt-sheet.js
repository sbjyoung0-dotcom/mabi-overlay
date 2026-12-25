// 만들면 이득 자세히 보기: 만들어 팔면 얼마가 남는지 영수증처럼 보여준다. 계산은 shared/profit.js가 한다.
window.ReceiptSheet = (() => {
  const M = window.mabi;
  const { h, icon, badge } = UI;
  const { button, group, row, stepper } = Controls;
  const { num, josa } = Friendly;
  const MAX_TIMES = 20;

  const line = (name, amount, note, tone) => h('div', { class: `receipt-line ${tone || ''}` },
    h('span', {}, name, note && h('small', { text: note })), h('b', { text: amount }));

  // recipe: 제작 이득 목록의 한 줄 (main/profit-service.js)
  function open(recipe) {
    const { name, ingredients, blocked } = recipe;
    const limit = Profit.limitOf(recipe); // 거래소에서 살 수 없는 재료로 만들 수 있는 횟수
    const seen = new Map(recipe.seen ? [[name, recipe.seen]] : []); // 이름 → 자세한 값
    let times = 1;
    let asking = false;

    const result = h('div', { class: 'results' });
    const sheet = Sheet.show({
      title: '만들면 얼마가 남을까요?',
      build: () => [
        h('div', { class: 'ask' }, badge(ItemLook.lookOf('craft', name), 60), h('h2', { text: name })),
        group([h('div', { class: 'field' }, h('b', { text: '몇 번 만들까요?' }),
          stepper({ value: 1, max: Math.max(1, Math.min(MAX_TIMES, limit ?? MAX_TIMES)), format: (n) => `${n}번`, onchange: (n) => { times = n; draw(); } }))]),
        result,
      ],
    });

    function calculate() {
      const top = seen.get(name);
      return Profit.profitOf({
        ...recipe, price: top ? top.lowest : recipe.price, average: top && top.average,
        ingredients: ingredients.map((i) => ({ ...i, tiers: seen.get(i.name)?.tiers })),
      }, times);
    }

    function verdict(c) {
      const gain = c.profit > 0;
      return h('div', { class: `verdict ${gain ? 'good' : 'bad'}` },
        h('span', { text: gain ? '만들면 이득이에요' : '만들면 손해예요' }),
        h('strong', { text: gain ? `약 ${num(c.profit)} 데카 남아요` : `약 ${num(-c.profit)} 데카 손해` }));
    }

    function warnings(c) {
      const list = [];
      if (blocked) list.push(`${Messages.explain(blocked)}. 지금 캐릭터로는 아직 만들 수 없어요`);
      for (const l of c ? c.lacking : []) list.push(`${josa(l.name, '이/가')} ${num(l.short)}개 모자란데, 지금은 파는 사람이 없어요`);
      if (c && c.stuck) list.push('가장 싼 값이 평균보다 훨씬 낮은데도 쌓여 있어요. 올려도 잘 안 팔릴 수 있어요');
      return list.map((text) => h('div', { class: 'notice' }, icon('triangle-alert', 20), h('span', { text })));
    }

    function receipt(c) {
      return h('div', { class: 'card receipt' },
        line('파는 값', `+${num(c.gross)}`, `하나에 ${num(c.unit)} · 대성공까지 평균 ${Number(c.count.toFixed(2))}개`),
        line('거래소 수수료 15%', `−${num(c.fee)}`),
        c.buy > 0 && line('사야 하는 재료', `−${num(c.buy)}`, c.rough ? '많이 사면 뒤로 갈수록 비싸져서 더 들 수 있어요' : null),
        c.give > 0 && line('가진 재료', `−${num(c.give)}`, '그냥 팔았으면 받았을 돈이에요'),
        line('남는 돈', `약 ${c.profit > 0 ? '+' : '−'}${num(Math.abs(c.profit))}`, null, 'total'));
    }

    function ingredientRow(i) {
      const need = i.need * times;
      const enough = i.have >= need;
      return row({
        lead: h('span', { class: `mark ${enough ? 'green' : 'orange'}` }, icon(enough ? 'check' : 'x', 16)),
        title: i.name, detail: `${num(need)}개 필요해요 · ${num(i.have)}개 있어요`,
        end: i.price === null ? '파는 사람 없음' : h('span', { class: 'price' }, PriceSheet.price(i.price)),
      });
    }

    function draw() {
      const c = calculate();
      const canMake = !blocked && c && c.lacking.length === 0;
      result.replaceChildren(...[
        ...warnings(c),
        c ? verdict(c) : h('div', { class: 'notice' }, icon('info', 20), h('span', { text: '지금 파는 사람이 없어서 얼마에 팔릴지 알 수 없어요' })),
        c && receipt(c),
        group(ingredients.map(ingredientRow), {
          title: '재료',
          note: asking ? '재료 값을 자세히 알아보고 있어요…' : ingredients.some((i) => i.price === null) ? '파는 사람이 없는 재료는 값을 몰라서 셈에 넣지 않았어요.' : null,
        }),
        h('div', { class: 'actions' },
          button('닫기', () => sheet.close()),
          canMake && button('제작하기', () => { sheet.close(); StartSheet.ask('craft', { displayName: name, variant: recipe.variant, craftCount: times }); }, { tone: 'green' })),
      ].filter(Boolean));
    }

    // 완성품의 평균 값과, 사야 하는 재료의 싼 값 세 가지를 하나씩 알아본다 (게임이 1초에 하나만 알려준다)
    async function look() {
      asking = true;
      draw();
      const wanted = [name, ...ingredients.filter((i) => i.price !== null && i.have < i.need * MAX_TIMES).map((i) => i.name)];
      for (const n of wanted) {
        if (seen.has(n)) continue;
        const d = await M.invoke(CH.MARKET_DETAIL, { name: n });
        if (!sheet.isOpen()) return;
        if (d.ok) { seen.set(n, d); draw(); }
      }
      asking = false;
      draw();
    }
    look();
  }

  return { open };
})();

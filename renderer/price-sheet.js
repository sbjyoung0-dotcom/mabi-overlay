// 값 자세히 보기: 가장 싼 값, 요즘 평균, 싼 것부터 몇 개 있는지. 시세와 내 물건이 함께 쓴다.
window.PriceSheet = (() => {
  const M = window.mabi;
  const { h, icon, badge } = UI;
  const { group, row, toggle, empty, loading } = Controls;
  const { num } = Friendly;

  const price = (n) => [h('b', { text: num(n) }), ' 데카'];

  function facts({ lowest, average, highest }) {
    const fact = (name, value, main) => value != null && h('div', { class: main ? 'main' : null }, h('span', { text: name }), h('strong', {}, price(value)));
    return h('div', { class: 'facts' }, fact('가장 싼 값', lowest, true), fact('요즘 평균', average), fact('가장 비싼 값', highest));
  }

  function tierList(tiers) {
    const most = Math.max(...tiers.map((t) => t.count));
    return group(tiers.map((t) => h('div', { class: 'tier' },
      h('span', { class: 'price' }, price(t.price)), h('span', { class: 'tier-bar' }, h('i', { style: `width:${Math.max(3, (t.count / most) * 100)}%` })), h('span', { text: `${num(t.count)}개` }))),
    { title: '싼 것부터 이만큼 있어요', note: '게임이 가장 싼 값 세 가지까지만 알려줘요.' });
  }

  function calculator(tiers) {
    const input = h('input', { type: 'text', inputmode: 'numeric', value: '10', maxlength: '7', 'aria-label': '살 개수' });
    const answer = h('p', { class: 'answer' });
    function update() {
      input.value = input.value.replace(/\D/g, '');
      const count = Number(input.value);
      const { cost, covered, complete } = MarketMath.costOf(count, tiers);
      if (!count) answer.textContent = '몇 개를 살지 써 보세요';
      else if (complete) answer.replaceChildren('모두 ', ...price(cost), '예요');
      else answer.replaceChildren(`${num(covered)}개까지는 `, ...price(cost), '예요. 그다음 값은 게임에서 봐 주세요');
    }
    const quick = [1, 10, 100, 1000].map((n) => h('button', { class: 'chip', text: `${num(n)}개`, onclick: () => { input.value = String(n); update(); } }));
    input.addEventListener('input', update);
    update();
    return h('section', { class: 'group' }, h('h3', { text: '몇 개를 사면 얼마일까요?' }),
      h('div', { class: 'card calc' }, h('div', { class: 'calc-line' }, icon('coins', 20), input, h('span', { text: '개' })), h('div', { class: 'chips' }, quick), answer));
  }

  // 원하는 값이 되면 Windows 알림으로 한 번 알려준다. lowest가 null이면 파는 사람이 생길 때 알려준다.
  function alertSwitch(name, lowest) {
    const mine = () => App.state.config.priceAlerts.find((a) => a.name === name);
    const set = (below) => App.save({ priceAlerts: [...App.state.config.priceAlerts.filter((a) => a.name !== name), ...(below === undefined ? [] : [{ name, below }])] });
    const title = lowest === null ? '파는 사람이 생기면 알려주기' : '싸지면 알려주기';
    const card = h('div', { class: 'card' });

    function targetField({ below }) {
      const input = h('input', {
        type: 'text', inputmode: 'numeric', value: String(below), maxlength: '9', 'aria-label': '알려줄 값',
        onchange: async () => { // 지금 값보다 싸야 뜻이 있다
          await set(Math.max(1, Math.min(lowest - 1, Number(input.value.replace(/\D/g, '')) || below)));
          input.value = String(mine().below);
        },
        onkeydown: (e) => { if (e.key === 'Enter') input.blur(); },
      });
      return h('label', { class: 'field inline alert-line' }, input, h('span', { text: '데카까지 내려가면 알려줄게요' }));
    }

    function draw() {
      const alert = mine();
      const end = toggle(!!alert, async (on) => { await set(on ? (lowest === null ? null : Math.max(1, Math.floor(lowest * 0.9))) : undefined); draw(); }, title);
      card.replaceChildren(...[row({ lead: badge({ icon: 'bell', color: 'red' }), title, end }), alert && lowest !== null && targetField(alert)].filter(Boolean));
    }
    draw();
    return h('section', { class: 'group' }, card, h('p', { class: 'group-note', text: '이 프로그램이 켜져 있을 때 한 번 알려주고 저절로 꺼져요.' }));
  }

  // above: 맨 위에 먼저 보여줄 것 (내 물건에서는 어디에 몇 개 있는지)
  function open(name, { above = null } = {}) {
    const gear = MarketGroups.groupOf(name)?.gear; // 장비는 한꺼번에 여러 개 사지 않는다
    let d = null;
    const sheet = Sheet.show({
      title: name,
      build() {
        if (!d) return [above, loading('값을 알아보고 있어요')];
        if (!d.ok) return [above, empty({ icon: 'info', title: d.message })];
        if (d.lowest === null) return [above, empty({ icon: 'store', title: '지금은 파는 사람이 없어요', detail: d.average ? `요즘 평균 값은 ${num(d.average)} 데카예요.` : null }), alertSwitch(name, null)];
        return [above, facts(d), tierList(d.tiers), d.lowest > 1 && alertSwitch(name, d.lowest), !gear && calculator(d.tiers)];
      },
    });
    M.invoke(CH.MARKET_DETAIL, { name }).then((r) => { d = r; if (sheet.isOpen()) sheet.draw(); });
  }

  return { open, price };
})();

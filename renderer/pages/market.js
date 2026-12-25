// 시세: 정해 둔 묶음(혹한·서리·해연 장비, 영혼석, 마력석)의 값과, 장비를 만들어 팔면 남는 돈
window.MarketPage = (() => {
  const M = window.mabi;
  const { h, icon, paint } = UI;
  const { chips, segmented, group, row, empty, loading, button } = Controls;
  const { num, when } = Friendly;
  const { GEAR_SLOTS, GROUPS, groupOf, shortName } = MarketGroups;
  const LIST_MS = 60_000; // 가장 싼 값은 1분마다 새로 받는다. 평균은 shared/averages.js가 정한다

  const VIEWS = {
    price: { channel: CH.MARKET_LIST, groups: GROUPS, data: null, fresh: App.createFreshness(LIST_MS), draw: drawPrices },
    profit: { channel: CH.MARKET_PROFIT, groups: GROUPS.filter((g) => g.gear), data: null, fresh: App.createFreshness(LIST_MS), draw: drawProfits },
  };
  let view = VIEWS.price;
  let picked = GROUPS[0].key;
  let sort = 'profit'; // 이득 순서: 'profit' 많이 남는 순 | 'stone' 마력석 하나당
  let chipBox; let listBox;

  function mount(root) {
    chipBox = h('div');
    listBox = h('div', { class: 'results' });
    root.append(segmented('price', [{ value: 'price', label: '시세', icon: 'tag' }, { value: 'profit', label: '만들면 이득', icon: 'trending-up' }], (key) => {
      view = VIEWS[key];
      if (!view.groups.some((g) => g.key === picked)) picked = view.groups[0].key;
      render();
    }), chipBox, listBox);
  }

  // ---------- 값 받아 오기 ----------
  async function load() {
    const mine = view;
    if (mine.loading) return;
    mine.loading = true;
    const r = await M.invoke(mine.channel);
    mine.loading = false;
    mine.fresh.mark(r.ok);
    if (r.ok || !mine.data || !mine.data.ok) mine.data = r; // 새로 못 받으면 아까 것을 그대로 둔다
    render();
  }

  const rowsNow = () => (view.data && view.data.ok ? view.data.rows.filter((r) => r.group === picked) : []);

  // 평균 값은 게임이 1초에 하나씩만 알려준다 → 보고 있는 묶음을 위에서부터 하나씩 채운다.
  let filling = false;
  const skip = new Set(); // 물어봐도 모르는 이름
  const askable = (rows) => rows.filter((r) => !skip.has(r.name));
  async function fill() {
    if (filling) return;
    filling = true;
    while (Shell.isShowing('market') && !Sheet.isAnyOpen()) {
      const next = view.data && view.data.ok && Averages.nextToAsk(askable(view.order(rowsNow())), askable(view.data.rows), Date.now());
      if (!next) break;
      const d = await M.invoke(CH.MARKET_DETAIL, { name: next.name });
      if (d.ok) next.seen = d;
      else if (d.reason === 'not_found' || d.reason === 'ambiguous_item') skip.add(next.name);
      else break; // 캐릭터가 일하는 중이거나 연결이 끊겼다 → 다음에 다시 그릴 때 이어서 한다
      draw();
    }
    filling = false;
  }

  // ---------- 그리기 ----------
  function draw() {
    paint(chipBox, [view === VIEWS.price, picked], () => chips(picked, view.groups.map((g) => ({ value: g.key, label: g.name })), (key) => { picked = key; render(); }));
    const d = view.data;
    if (!d) paint(listBox, 'loading', () => loading('거래소에 물어보고 있어요'));
    else if (!d.ok) paint(listBox, d.message, () => empty({ icon: 'info', title: d.message, action: button('다시 보기', load, { icon: 'refresh-cw' }) }));
    else view.draw(rowsNow(), d.at);
  }

  function render() {
    draw();
    if (view.fresh.isStale()) load(); else fill();
  }

  const progress = (rows) => Averages.progressText(askable(rows), Date.now());
  const progressLine = (text) => text && h('p', { class: 'progress' }, h('span', { class: 'spinner small' }), text);

  // ---------- 시세 ----------
  VIEWS.price.order = (rows) => [...rows].sort((a, b) => (b.price ?? -1) - (a.price ?? -1) || a.name.localeCompare(b.name, 'ko'));

  // 지금 몇 개나 팔고 있는지. 게임이 싼 값 세 가지까지만 알려주므로 셋이면 더 있을 수 있다.
  function listed({ tiers }) {
    const count = tiers.reduce((sum, t) => sum + t.count, 0);
    return `${num(count)}개${tiers.length >= 3 ? ' 이상' : ''} 파는 중`;
  }

  function priceDetail(r) {
    const mine = r.have ? `내 것 ${num(r.have)}개` : null; // "있어요"라고만 하면 거래소에 있는 개수로 읽힌다
    if (r.price === null) return mine;
    const known = r.seen ? [r.seen.average && `평균 ${num(r.seen.average)}`, r.slot && Averages.showsCount(r, Date.now()) && listed(r.seen)] : ['평균 …'];
    return [...known, mine].filter(Boolean).join(' · ');
  }

  function drawPrices(rows, at) {
    const alerts = new Set(App.state.config.priceAlerts.map((a) => a.name));
    const lines = view.order(rows).map((r) => ({ name: r.name, slot: r.slot, price: r.price, detail: priceDetail(r), bell: alerts.has(r.name) }));
    const line = (r) => row({
      title: shortName(r.name), detail: r.detail, muted: r.price === null, chevron: true, onclick: () => PriceSheet.open(r.name),
      end: [r.bell && icon('bell', 15), r.price === null ? '파는 사람 없음' : h('span', { class: 'price' }, PriceSheet.price(r.price))],
    });
    paint(listBox, [lines, progress(rows), at], () => [
      progressLine(progress(rows)),
      ...[...GEAR_SLOTS, null].map((slot) => [slot, lines.filter((r) => r.slot === slot)]).filter(([, l]) => l.length)
        .map(([slot, l]) => group(l.map(line), { title: slot })),
      h('p', { class: 'group-note', text: `가장 싼 한 개 값이에요 (${when(at)}). 1분마다, 평균은 30분마다 저절로 새로 봐요.` }),
    ]);
  }

  // ---------- 만들면 이득 ----------
  const SECTIONS = [
    { title: '만들면 이득이에요', has: (c) => c && c.profit > 0 && !c.stuck },
    { title: '잘 안 팔릴 수 있어요', note: '값은 높지만, 평균보다 훨씬 싸게 내놔도 쌓여 있어요.', has: (c) => c && c.profit > 0 && c.stuck },
    { title: '만들면 손해예요', has: (c) => c && c.profit <= 0 },
    { title: '값을 알 수 없어요', note: '지금은 파는 사람이 없어요.', has: (c) => !c },
  ];

  function withProfit(r) {
    const calc = Profit.profitOf({ ...r, average: r.seen && r.seen.average });
    const stones = r.ingredients.reduce((sum, i) => sum + (groupOf(i.name)?.key === 'mana' ? i.need : 0), 0);
    return { ...r, calc, stones, perStone: calc && stones ? Math.round(calc.profit / stones) : null };
  }

  const score = (r) => (!r.calc ? -Infinity : sort === 'stone' && r.perStone !== null ? r.perStone : r.calc.profit);
  VIEWS.profit.order = (rows) => rows.map((r) => [r, score(withProfit(r))]).sort((a, b) => b[1] - a[1]).map(([r]) => r);

  const signed = (n) => `${n > 0 ? '+' : '−'}${num(Math.abs(n))}`;

  function drawProfits(rows, at) {
    const lines = view.order(rows).map(withProfit);
    const reasons = new Set(lines.map((r) => r.blocked));
    const allBlocked = reasons.size === 1 ? [...reasons][0] : null; // 모두 같은 까닭으로 못 만들면 줄마다 쓰지 않고 위에 한 번만
    const line = (r) => row({
      title: shortName(r.name), chevron: true, onclick: () => ReceiptSheet.open(rows.find((x) => x.name === r.name)),
      detail: [r.perStone !== null && `마력석 ${r.stones}개 · 하나당 ${signed(r.perStone)}`, !allBlocked && r.blocked && Messages.explain(r.blocked)]
        .filter(Boolean).map((text) => h('span', { text })),
      end: r.calc && h('b', { class: r.calc.profit > 0 ? 'gain' : 'loss', text: signed(r.calc.profit) }),
    });
    paint(listBox, [lines, sort, progress(rows), at], () => [
      allBlocked && h('div', { class: 'notice' }, icon('info', 20), h('span', { text: `${Messages.explain(allBlocked)}. 지금 캐릭터로는 아직 만들 수 없지만, 얼마가 남는지 미리 볼 수 있어요.` })),
      lines.some((r) => r.stones > 0) && segmented(sort, [{ value: 'profit', label: '많이 남는 순' }, { value: 'stone', label: '마력석 하나당' }], (value) => { sort = value; draw(); }),
      progressLine(progress(rows)),
      ...SECTIONS.map((s) => [s, lines.filter((r) => s.has(r.calc))]).filter(([, l]) => l.length).map(([s, l]) => group(l.map(line), s)),
      h('p', { class: 'group-note', text: `한 번 만들어 팔 때 남는 돈(데카)이에요. 재료값과 거래소 수수료 15%를 빼고, 대성공할 확률도 넣었어요 (${when(at)}). 1분마다 저절로 새로 계산해요.` }),
    ]);
  }

  return { id: 'market', title: '시세', icon: 'tag', mount, render };
})();

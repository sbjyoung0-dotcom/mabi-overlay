// 할 일: 게임의 성장 가이드에 나오는 오늘·이번 주 할 일
window.TodoPage = (() => {
  const M = window.mabi;
  const { h, icon } = UI;
  const { group, row, ring, empty, loading, button } = Controls;
  const { num } = Friendly;
  const fresh = App.createFreshness(60_000);
  let box;
  let shown = false;
  let reading = false;

  function mount(root) { box = h('div', { class: 'results' }); root.append(box); }

  function detail(e) {
    if (e.locked) return e.hint || '아직 열리지 않았어요';
    if (e.done) return '다 했어요!';
    if (e.entryItem) return `${e.entryItem.name} ${num(e.entryItem.count)}개 있어요`;
    return `${num(e.remaining)}번 남았어요`;
  }

  function mark(e) {
    if (e.locked) return h('span', { class: 'mark gray' }, icon('lock', 15));
    return h('span', { class: e.done ? 'mark green' : 'mark hollow' }, e.done && icon('check', 17));
  }

  const part = (title, g) => group(g.list.map((e) => row({ lead: mark(e), title: e.name, detail: detail(e), muted: e.done || e.locked })), { title });

  function summary(name, color, g) {
    return h('div', { class: 'summary' }, ring(g.total ? g.done / g.total : 0, color),
      h('div', {}, h('span', { text: name }), h('b', { text: `${g.total}개 중 ${g.done}개` })));
  }

  async function refresh() {
    if (reading) return;
    reading = true;
    if (!shown) box.replaceChildren(loading('할 일을 보고 있어요'));
    const g = await M.invoke(CH.GUIDE_GET);
    reading = false;
    fresh.mark(g.ok);
    if (!g.ok) {
      if (shown && g.reason === 'busy') return; // 일하는 중이면 아까 본 것을 그대로 둔다
      shown = false;
      box.replaceChildren(empty({ icon: 'list-checks', title: g.message, detail: g.hint, action: button('다시 보기', refresh, { icon: 'refresh-cw' }) }));
      return;
    }
    shown = true;
    box.replaceChildren(
      h('div', { class: 'card summaries' }, summary('오늘', 'green', g.daily), summary('이번 주', 'blue', g.weekly)),
      part('오늘 할 일', g.daily), part('이번 주에 할 일', g.weekly),
      button('다시 보기', refresh, { icon: 'refresh-cw' }));
  }

  return { id: 'todo', title: '할 일', icon: 'list-checks', mount, render: () => { if (fresh.isStale()) refresh(); } };
})();

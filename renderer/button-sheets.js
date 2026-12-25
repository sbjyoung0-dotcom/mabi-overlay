// 홈의 버튼을 만들고 바꾸는 창
window.ButtonSheets = (() => {
  const M = window.mabi;
  const { h, icon, badge } = UI;
  const { button, group, row, stepper, toggle, searchField, loading, empty } = Controls;
  const { JOB_KINDS } = JobKinds;
  const { num } = Friendly;
  const MAX_ROWS = 80; // 제작은 2,000개가 넘는다. 한꺼번에 그리지 않고 이름으로 좁히게 한다.

  const WORDS = {
    gather: { pick: '무엇을 모을까요?', amount: '몇 번 모을까요?' },
    alter: { pick: '무엇을 맡길까요?', amount: '몇 칸 맡길까요?' },
    craft: { pick: '무엇을 만들까요?', amount: '몇 번 만들까요?' },
  };

  const favorites = (kind) => App.state.config[JOB_KINDS[kind].favorites];
  const saveFavorites = (kind, list) => App.save({ [JOB_KINDS[kind].favorites]: list });
  const indexOf = (kind, name, variant) => favorites(kind).findIndex((f) => f.displayName === name && (f.variant ?? null) === variant);

  function amountNote(kind, amount) {
    const wings = num(JobKinds.wingsFor(kind, amount));
    if (kind === 'gather') return `한 번에 100개씩, 최대 ${num(amount * JobKinds.PER_GATHER)}개를 모아요. 날개는 ${wings}개 써요.`;
    if (kind === 'alter') return `한 칸에 날개를 5개씩, 모두 ${wings}개 써요.`;
    return '몇 번을 만들어도 날개는 5개만 써요.';
  }

  // 횟수와 (가공이면) 저절로 또 맡기기. 바뀔 때마다 change(새 값)을 부른다.
  function form(kind, fav, change) {
    const { amountKey, max } = JOB_KINDS[kind];
    const unit = kind === 'alter' ? '칸' : '번';
    const parts = [group([
      h('div', { class: 'field' }, h('b', { text: WORDS[kind].amount }),
        stepper({ value: fav[amountKey], max, format: (n) => `${n}${unit}`, onchange: (n) => change({ [amountKey]: n }) })),
    ], { note: amountNote(kind, fav[amountKey]) })];
    if (kind === 'alter') {
      parts.push(group([
        h('div', { class: 'field inline' }, h('b', { text: '저절로 또 맡기기' }), toggle(fav.autoRequeue, (on) => change({ autoRequeue: on }), '저절로 또 맡기기')),
        fav.autoRequeue && h('div', { class: 'field' }, h('b', { text: '몇 칸 모이면 받을까요?' }),
          stepper({ value: fav.collectThreshold || 1, max: 7, format: (n) => `${n}칸`, onchange: (n) => change({ collectThreshold: n }) })),
      ], {
        note: fav.autoRequeue
          ? '다 되면 캐릭터가 스스로 가서 받고 다시 맡겨요. 한 칸에 날개를 5개씩 써요. 더 기다릴 것이 없으면 덜 모여도 받아요.'
          : '켜면 다 됐을 때 캐릭터가 스스로 가서 받고 다시 맡겨요.',
      }));
    }
    return parts;
  }

  const heading = (kind, name, detail) => h('div', { class: 'ask' }, badge(ItemLook.lookOf(kind, name), 60), h('h2', { text: name }), detail && h('p', { text: detail }));

  // ---------- 바꾸기 ----------
  function edit(kind, index) {
    const { displayName } = favorites(kind)[index];
    const sheet = Sheet.show({
      title: '버튼 바꾸기',
      build: () => [
        heading(kind, displayName),
        form(kind, favorites(kind)[index], async (patch) => {
          const redraw = 'autoRequeue' in patch; // 스위치를 켜고 끄면 보이는 항목이 달라진다
          await saveFavorites(kind, favorites(kind).map((f, i) => (i === index ? { ...f, ...patch } : f)));
          if (redraw) sheet.draw(); else updateNote(kind, sheet, favorites(kind)[index]);
        }),
        h('div', { class: 'actions' },
          button('버튼 지우기', remove, { tone: 'red', icon: 'trash-2' }),
          button('다 했어요', () => sheet.close(), { tone: 'blue' })),
      ],
    });
    async function remove() {
      const before = favorites(kind);
      sheet.close();
      await saveFavorites(kind, before.filter((_, i) => i !== index));
      Toast.show(`${displayName} 버튼을 지웠어요`, 'info', { text: '되돌리기', onclick: () => saveFavorites(kind, before) });
    }
  }

  // 누르고 있는 − + 단추가 사라지지 않도록, 횟수가 바뀔 때는 설명 글만 고친다.
  function updateNote(kind, sheet, fav) {
    const note = document.querySelector('#sheets .sheet-layer:last-child .group-note');
    if (sheet.isOpen() && note) note.textContent = amountNote(kind, fav[JOB_KINDS[kind].amountKey]);
  }

  // ---------- 만들기 ----------
  function add(kind) {
    let list = null; // { ok, rows, message }
    let query = '';
    let results = null;

    const sheet = Sheet.show({ title: WORDS[kind].pick, build: pickStep });

    function pickStep() {
      if (!list) return loading('할 수 있는 것을 찾고 있어요');
      if (!list.ok) return empty({ icon: 'unplug', title: list.message, action: button('다시 해 보기', load, { icon: 'refresh-cw' }) });
      results = h('div', { class: 'results' });
      const field = searchField({ placeholder: '이름으로 찾기 (ㅌㄴㅁ처럼 써도 돼요)', value: query, onsearch: (text) => { query = text; drawResults(); } });
      drawResults();
      return [field.node, results];
    }

    function drawResults() {
      const found = query.trim() ? list.rows.filter((r) => MatchName.matchName(r.name, query)) : list.rows;
      if (found.length === 0) { results.replaceChildren(empty({ icon: 'search', title: '찾는 것이 없어요', detail: '레벨이 모자라면 여기에 나오지 않아요.' })); return; }
      results.replaceChildren(group(found.slice(0, MAX_ROWS).map(choiceRow), {
        note: found.length > MAX_ROWS ? `모두 ${num(found.length)}개예요. 이름을 쓰면 더 빨리 찾을 수 있어요.` : null,
      }));
    }

    function choiceRow(r) {
      const has = indexOf(kind, r.name, r.variant) >= 0;
      const detail = [];
      if (r.yields.length) detail.push(`${{ alter: '한 칸', craft: '한 번' }[kind]}에 ${r.yields.map((y) => `${num(y)}개`).join(' 또는 ')}`);
      if (r.ingredients.length) detail.push(r.ingredients.map((i) => `${i.name} ${num(i.need)}`).join(', '));
      if (r.reason) detail.push(Messages.explain(r.reason));
      return row({
        lead: badge(ItemLook.lookOf(kind, r.name)), title: r.name, muted: !r.ready,
        detail: detail.map((text) => h('span', { text })), end: has ? '있어요' : null, chevron: true,
        onclick: () => { if (has) { sheet.close(); edit(kind, indexOf(kind, r.name, r.variant)); } else amountStep(r); },
      });
    }

    function amountStep(r) {
      const { amountKey, initial } = JOB_KINDS[kind];
      let fav = { displayName: r.name, ...(r.variant == null ? {} : { variant: r.variant }), [amountKey]: initial };
      if (kind === 'alter') fav = { ...fav, autoRequeue: false, collectThreshold: initial };
      sheet.draw(() => [
        heading(kind, r.name, r.variant == null ? null : r.ingredients.map((i) => `${i.name} ${num(i.need)}`).join(', ')),
        form(kind, fav, (patch) => {
          fav = { ...fav, ...patch };
          if ('autoRequeue' in patch) sheet.draw(); else updateNote(kind, sheet, fav);
        }),
        h('div', { class: 'actions' },
          button('뒤로', () => sheet.draw(pickStep), { icon: 'chevron-left' }),
          button('버튼 만들기', async () => {
            sheet.close();
            await saveFavorites(kind, [...favorites(kind), fav]);
            Toast.show(`${r.name} 버튼을 만들었어요`, 'good');
          }, { tone: 'blue' })),
      ]);
    }

    async function load() {
      list = null;
      sheet.draw(pickStep);
      list = await M.invoke(CH.CHOICES, { kind });
      if (sheet.isOpen()) sheet.draw(pickStep);
    }
    load();
  }

  return { add, edit };
})();

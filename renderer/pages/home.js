// 홈: 지금 상황 → 가공 시설 → 순서대로 하기 → 내가 만든 버튼
window.HomePage = (() => {
  const { h, icon, badge, paint } = UI;
  const { button, toggle, chain } = Controls;
  const { JOB_KINDS, routineWings } = JobKinds;
  const { num } = Friendly;
  const boxes = {};

  const SECTIONS = [
    { kind: 'gather', title: '채집하기', hint: '모으고 싶은 것을 골라 버튼을 만들어요' },
    { kind: 'alter', title: '가공하기', hint: '시설에 맡기고 싶은 것을 골라 버튼을 만들어요' },
    { kind: 'craft', title: '제작하기', hint: '만들고 싶은 것을 골라 버튼을 만들어요' },
  ];

  function mount(root) {
    for (const name of ['status', 'wallet', 'news', 'facilities', 'auto', 'routine', ...SECTIONS.map((s) => s.kind)]) {
      boxes[name] = h('div', { class: `home-${name}` });
      root.append(boxes[name]);
    }
  }

  function statusCard(s) {
    return h('div', { class: `status ${s.tone}` },
      h('div', { class: 'status-head' }, badge(s, 46), h('div', {}, s.above && h('small', { text: s.above }), h('b', { text: s.title }), s.detail && h('p', { text: s.detail }))),
      s.chain && chain(s.chain),
      s.ratio != null && h('div', { class: 'track' }, h('i', { style: `width:${Math.max(4, Math.round(s.ratio * 100))}%` })),
      s.steps && h('ol', { class: 'steps' }, s.steps.map((text) => h('li', { text }))),
      s.note && h('p', { class: 'status-note', text: s.note }),
      s.stoppable && button(s.stopping ? '멈추고 있어요' : '멈추기', App.stopJob, { tone: 'red', icon: 'square', disabled: s.stopping }));
  }

  // 정령의 날개와 가방 무게
  function wallet({ wings, weight }) {
    const full = weight && weight.max ? weight.current / weight.max : 0;
    return h('div', { class: 'wallet' },
      wings != null && h('div', { title: '정령의 날개' }, icon('feather', 17), h('span', { text: '날개' }), h('b', { text: num(wings) })),
      weight && h('div', { class: full >= 0.9 ? 'warn' : '', title: '가방 무게' }, icon('backpack', 17), h('span', { text: '가방' }), h('b', { text: full >= 0.9 ? `${Math.round(full * 100)}% 찼어요` : `${Math.round(full * 100)}%` })));
  }

  const NEWS_ICON = { good: 'check', bad: 'triangle-alert', info: 'info' };
  function newsCard([kind, n]) {
    return h('div', { class: `news ${n.tone}` },
      h('span', { class: 'mark' }, icon(NEWS_ICON[n.tone], 17)),
      h('div', {}, h('b', { text: n.title }), n.detail && h('p', { text: n.detail })),
      h('button', { class: 'round-btn small', title: '지우기', onclick: () => App.dismissNews(kind) }, icon('x', 15)));
  }

  function facilityTile(f) {
    return h('div', { class: 'facility', title: f.names.join(', ') || null },
      h('div', { class: 'facility-head' }, badge(ItemLook.FACILITY_LOOK[f.key], 26), h('b', { text: f.name })),
      h('div', { class: 'slots', role: 'img', 'aria-label': `다 된 것 ${f.done}칸` }, f.slots.map((s) => h('i', { class: s }))),
      // 받기는 이 버튼에서만 한다. 타일을 눌러 받게 하면 잘못 눌러 받는 일이 생긴다.
      f.done
        ? h('button', { class: 'take', text: `받기 ${f.done}`, onclick: () => App.startJob({ kind: 'collect', displayName: f.collect }) })
        : h('span', { class: 'facility-text', text: f.text }));
  }

  function autoRow({ names, paused, spent }) {
    const who = names.length > 1 ? `${names[0]} 외 ${names.length - 1}개` : names[0];
    return h('div', { class: 'card auto-row' },
      badge({ icon: 'repeat', color: paused ? 'gray' : 'blue' }),
      h('div', { class: 'row-text' }, h('span', { class: 'row-title', text: '저절로 또 맡기기' }),
        h('span', { class: 'row-detail', text: paused ? '지금은 쉬고 있어요' : `${who}${spent ? ` · 오늘 날개 ${num(spent)}개 썼어요` : ''}` })),
      toggle(!paused, (on) => App.pauseAuto(!on), '저절로 또 맡기기'));
  }

  function favoriteTile(kind, f, index) {
    const amount = f[JOB_KINDS[kind].amountKey];
    return h('div', { class: 'tile' },
      h('button', { class: 'tile-go', title: f.displayName, onclick: () => StartSheet.ask(kind, f) },
        badge(ItemLook.lookOf(kind, f.displayName), 36),
        h('span', { class: 'tile-text' }, h('b', { text: f.displayName }),
          h('span', { class: 'tile-amount' }, JobText.AMOUNT[kind](amount), f.autoRequeue && icon('repeat', 13)))),
      h('button', { class: 'tile-more', title: '버튼 바꾸기', onclick: () => ButtonSheets.edit(kind, index) }, icon('ellipsis', 18)));
  }

  function routineTile(r, index) {
    return h('div', { class: 'tile wide' },
      h('button', { class: 'tile-go', title: r.name, onclick: () => RoutineSheets.ask(index) },
        badge({ icon: 'list-ordered', color: 'purple' }, 36),
        h('span', { class: 'tile-text' }, h('b', { text: RoutineSheets.nameOf(r) }), chain(r.steps),
          h('span', { class: 'tile-amount', text: `${r.laps > 1 ? `${r.laps}바퀴 · ` : ''}날개 ${num(routineWings(r))}개` }))),
      h('button', { class: 'tile-more', title: '순서 바꾸기', onclick: () => RoutineSheets.edit(index) }, icon('ellipsis', 18)));
  }

  // 제목 + 만들어 둔 것들. 아직 없으면 만들기 버튼을 크게 보여준다.
  function section({ title, make, hint, add }, tiles) {
    return [
      h('div', { class: 'section-head' }, h('h3', { text: title }), tiles.length > 0 && h('button', { class: 'link', onclick: add }, icon('plus', 16), '추가')),
      tiles.length > 0 ? h('div', { class: 'tiles' }, tiles) : h('button', { class: 'tile-new', onclick: add }, icon('plus', 22), h('b', { text: make }), h('span', { text: hint })),
    ];
  }

  const ROUTINE = { title: '순서대로 하기', make: '순서 만들기', hint: '버튼 여러 개를 이어서 한 번에 시켜요', add: () => RoutineSheets.edit() };

  const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  function render(state) {
    const { config, conn, news, autoPaused } = state;
    const connected = !!conn && conn.connected;

    paint(boxes.status, Status.view(state), statusCard);
    paint(boxes.wallet, connected ? state.status : null, (s) => s && wallet(s));
    paint(boxes.news, Object.entries(news).sort((a, b) => b[1].at - a[1].at), (list) => list.map(newsCard));

    paint(boxes.facilities, connected ? Status.facilities(state, Date.now()) : [], (list) => list.length > 0 && [
      h('div', { class: 'section-head' }, h('h3', { text: '가공 시설' })),
      h('div', { class: 'facilities' }, list.map(facilityTile)),
    ]);

    const auto = config.alterFavorites.filter((f) => f.autoRequeue).map((f) => f.displayName);
    const spent = config.autoSpentWings.date === todayKey() ? config.autoSpentWings.amount : 0;
    paint(boxes.auto, auto.length ? { names: auto, paused: autoPaused, spent } : null, (a) => a && autoRow(a));

    const isShown = (name) => config.visibleWidgets[name] !== false;
    for (const s of SECTIONS) {
      const list = isShown(s.kind) ? config[JOB_KINDS[s.kind].favorites] : null;
      paint(boxes[s.kind], list, (favs) => favs && section({ ...s, make: '버튼 만들기', add: () => ButtonSheets.add(s.kind) }, favs.map((f, i) => favoriteTile(s.kind, f, i))));
    }
    // 이어서 시킬 버튼이 하나도 없으면 순서대로 하기는 아직 보여주지 않는다
    const hasButtons = SECTIONS.some((s) => config[JOB_KINDS[s.kind].favorites].length > 0);
    paint(boxes.routine, isShown('routine') && (hasButtons || config.routines.length > 0) ? config.routines : null, (list) => list && section(ROUTINE, list.map(routineTile)));
  }

  return { id: 'home', title: '홈', icon: 'house', mount, render };
})();

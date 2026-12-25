// 창 틀: 자리 옮기기, 작은 막대로 줄이기, 화면 고르기, 클릭 받을 곳 알리기.
// 클릭을 받을지는 메인이 커서 위치로 정하므로(게임이 앞에 있어도 눌린다) 여기서는 사각형만 알려준다.
window.Shell = (() => {
  const M = window.mabi;
  const { h, icon, badge, paint } = UI;
  const $ = (id) => document.getElementById(id);
  const DRAG_START_PX = 5; // 이보다 적게 움직이면 끌기가 아니라 누르기
  const pages = new Map();
  let currentId = null;
  let drag = null;

  // ---------- 화면 ----------
  function addPage(page) {
    const root = h('section', { class: 'page', id: `page-${page.id}`, hidden: true });
    $('pages').append(root);
    page.mount(root);
    pages.set(page.id, { ...page, root });
    $('tabs').append(h('button', { class: 'tab', 'data-tab': page.id, onclick: () => go(page.id) }, icon(page.icon, 24), h('span', { text: page.title })));
  }

  // 다른 화면으로. 이미 보고 있는 화면이면 맨 위로 올라간다 → 일을 시작하면 위에 있는 '지금 상황'이 바로 보인다.
  function go(id) {
    Sheet.closeAll();
    const page = pages.get(id);
    currentId = id;
    for (const p of pages.values()) p.root.hidden = p !== page;
    for (const t of $('tabs').children) t.toggleAttribute('data-on', t.dataset.tab === id);
    $('page-title').textContent = page.title;
    $('pages').scrollTop = 0;
    if (page.onshow) page.onshow();
    if (page.render) page.render(App.state);
  }

  // 지금 이 화면을 보고 있는지 (작은 막대로 줄였으면 아니다)
  const isShowing = (id) => currentId === id && !$('window').hidden;

  // ---------- 자리 ----------
  // 저장된 자리가 모니터 밖이면 안으로 당겨 보여준다. 저장된 값은 그대로 둔다 —
  // 큰 창은 당겨지더라도 작은 막대로 줄이면 원래 자리로 돌아간다.
  function place() {
    if (drag) return;
    for (const box of [$('window'), $('pill'), $('through')]) {
      if (box.hidden) continue;
      const r = box.getBoundingClientRect();
      const { x, y } = Geometry.clampToBounds({ ...App.state.config.panel, w: r.width, h: r.height }, { width: window.innerWidth, height: window.innerHeight });
      box.style.left = `${x}px`;
      box.style.top = `${y}px`;
    }
    reportRects();
  }

  let reported = '';
  function reportRects() {
    // 끄는 동안 커서가 창보다 앞서 나가도 놓치지 않게 화면 전체를 잡는다.
    const rects = drag ? [{ x: 0, y: 0, w: window.innerWidth, h: window.innerHeight }]
      : [...document.querySelectorAll('.hit')].filter((el) => !el.hidden).map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height };
      });
    const key = JSON.stringify(rects);
    if (key === reported) return;
    reported = key;
    M.invoke(CH.WINDOW_RECTS, rects);
  }

  function onPointerDown(e) {
    const area = e.target.closest('[data-drag]');
    if (!area || e.button !== 0 || (e.target.closest('button') && area !== $('pill'))) return;
    const box = area.closest('.hit');
    const r = box.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY };
    let moved = false;
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < DRAG_START_PX) return;
      if (App.state.config.locked) return;
      if (!moved) { moved = true; drag = box; box.classList.add('dragging'); reportRects(); }
      box.style.left = `${r.left + ev.clientX - start.x}px`;
      box.style.top = `${r.top + ev.clientY - start.y}px`;
    };
    const end = (ev) => {
      area.removeEventListener('pointermove', move);
      area.removeEventListener('pointerup', end);
      area.removeEventListener('pointercancel', end);
      if (!moved) { if (area === $('pill') && ev.type === 'pointerup') setCompact(false); return; }
      drag = null;
      box.classList.remove('dragging');
      const now = box.getBoundingClientRect();
      const { x, y } = Geometry.clampToBounds({ x: now.left, y: now.top, w: now.width, h: now.height }, { width: window.innerWidth, height: window.innerHeight });
      App.save({ panel: { x, y } });
    };
    area.setPointerCapture(e.pointerId);
    area.addEventListener('pointermove', move);
    area.addEventListener('pointerup', end);
    area.addEventListener('pointercancel', end);
  }

  // ---------- 줄이기·숨기기 ----------
  const setCompact = (compact) => App.save({ compact });

  function hide() {
    if (App.state.config.hideTipSeen) { M.invoke(CH.WINDOW_HIDE); return; }
    // 처음 숨길 때 다시 여는 방법을 먼저 알려준다.
    const sheet = Sheet.show({
      title: '화면에서 숨길까요?',
      build: () => [
        h('p', { class: 'sheet-text', text: '숨겨도 하던 일은 계속해요. 다시 보고 싶으면 이렇게 하세요.' }),
        h('ol', { class: 'steps' },
          h('li', { text: '바탕화면의 mabi-overlay를 한 번 더 눌러요' }),
          h('li', { text: '또는 화면 오른쪽 아래 시계 옆의 주황색 아이콘을 눌러요' })),
        h('div', { class: 'actions' },
          Controls.button('그만두기', () => sheet.close()),
          Controls.button('숨기기', async () => { sheet.close(); await App.save({ hideTipSeen: true }); M.invoke(CH.WINDOW_HIDE); }, { tone: 'blue' })),
      ],
    });
  }

  // ---------- 그리기 ----------
  function renderPill(state) {
    const s = Status.view(state);
    paint($('pill'), { ...s, wide: state.config.size }, () => [
      badge(s, 30), h('span', { class: 'pill-text', text: s.short }), icon('chevron-right', 18),
    ]);
  }

  function render(state) {
    const { config, through } = state;
    document.documentElement.dataset.theme = config.theme;
    document.documentElement.dataset.size = config.size;
    document.body.classList.toggle('locked', config.locked);
    $('window').hidden = through || config.compact;
    $('pill').hidden = through || !config.compact;
    $('through').hidden = !through;
    if (!$('pill').hidden) renderPill(state);
    if (!$('window').hidden && pages.get(currentId).render) pages.get(currentId).render(state);
    place();
  }

  function init() {
    $('btn-small').append(icon('minimize-2', 15), '작게');
    $('btn-small').onclick = () => setCompact(true);
    $('btn-hide').append(icon('eye-off', 15), '숨기기');
    $('btn-hide').onclick = hide;
    $('through').append(icon('mouse-pointer-click', 18), h('span', { text: '지금은 게임만 눌려요' }),
      h('button', { text: '끄기', onclick: () => M.invoke(CH.CLICKTHROUGH_TOGGLE) }));
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', (e) => { if (e.key === 'F8') { e.preventDefault(); M.invoke(CH.CLICKTHROUGH_TOGGLE); } });
    // 모니터를 바꾸면 메인의 setBounds 직후에는 innerWidth가 아직 옛 값일 수 있어 resize도 기다린다.
    window.addEventListener('resize', place);
    M.on(CH.EV_DISPLAYS, place);
    new ResizeObserver(place).observe($('pill'));
  }

  return { init, addPage, go, render, isShowing };
})();

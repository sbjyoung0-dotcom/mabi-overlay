// 설정
window.SettingsPage = (() => {
  const M = window.mabi;
  const { h, badge, paint } = UI;
  const { group, row, toggle, segmented, button } = Controls;
  let box;
  let info = null; // { version, displays }

  function mount(root) { box = h('div'); root.append(box); }

  const line = (look, title, end, detail) => row({ lead: badge(look), title, end, detail });

  // 모니터를 놓인 모양 그대로 작게 그린다. 누르면 그 모니터로 옮긴다.
  function monitorMap(displays) {
    const left = Math.min(...displays.map((d) => d.bounds.x));
    const top = Math.min(...displays.map((d) => d.bounds.y));
    const width = Math.max(...displays.map((d) => d.bounds.x + d.bounds.width)) - left;
    const height = Math.max(...displays.map((d) => d.bounds.y + d.bounds.height)) - top;
    const pct = (n, all) => `${(n / all) * 100}%`;
    return h('div', { class: 'monitors', style: `aspect-ratio:${width}/${height}` }, displays.map((d) => h('button', {
      'aria-pressed': String(d.current), title: d.label,
      style: `left:${pct(d.bounds.x - left, width)};top:${pct(d.bounds.y - top, height)};width:${pct(d.bounds.width, width)};height:${pct(d.bounds.height, height)}`,
      onclick: async () => { info = await M.invoke(CH.DISPLAY_PICK, { id: d.id }); render(App.state); },
    }, h('b', { text: String(d.number) }), d.current && h('span', { text: '여기' }))));
  }

  function build({ config, displays, version }) {
    const { save } = App;
    const pick = (key, sub) => toggle(config[key][sub] !== false, (on) => save({ [key]: { ...App.state.config[key], [sub]: on } }), sub);
    return [
      group([
        h('div', { class: 'field' }, h('b', { text: '색' }), segmented(config.theme, [{ value: 'dark', label: '어둡게', icon: 'moon' }, { value: 'light', label: '밝게', icon: 'sun' }], (theme) => save({ theme }))),
        h('div', { class: 'field' }, h('b', { text: '크기' }), segmented(config.size, [{ value: 'small', label: '작게' }, { value: 'normal', label: '보통' }, { value: 'large', label: '크게' }], (size) => save({ size }))),
      ], { title: '보이는 모습' }),
      displays.length > 1 && group([h('div', { class: 'field' }, h('b', { text: '어느 모니터에 보일까요?' }), monitorMap(displays))]),
      group([
        line({ icon: 'bell', color: 'red' }, '가공이 끝나면 알려주기', toggle(config.notifyOnComplete, (on) => save({ notifyOnComplete: on }), '가공이 끝나면 알려주기')),
        line({ icon: 'bell', color: 'red' }, '시킨 일이 끝나면 알려주기', toggle(config.notifyOnJobDone, (on) => save({ notifyOnJobDone: on }), '시킨 일이 끝나면 알려주기'), '모으기, 맡기기, 만들기, 순서대로 하기'),
        line({ icon: 'pin', color: 'orange' }, '창을 움직이지 않게 하기', toggle(config.locked, (on) => save({ locked: on }), '창을 움직이지 않게 하기')),
      ], { title: '알림과 창', note: '창은 맨 위 제목 줄을 잡고 끌면 움직여요.' }),
      group([
        line({ icon: 'list-ordered', color: 'purple' }, '순서대로 하기', pick('visibleWidgets', 'routine')),
        line({ icon: 'pickaxe', color: 'green' }, '채집하기', pick('visibleWidgets', 'gather')),
        line({ icon: 'layers', color: 'orange' }, '가공하기', pick('visibleWidgets', 'alter')),
        line({ icon: 'hammer', color: 'red' }, '제작하기', pick('visibleWidgets', 'craft')),
      ], { title: '홈에 보일 것' }),
      group(Facilities.FACILITIES.map((f) => line(ItemLook.FACILITY_LOOK[f.key], f.name, pick('visibleFacilities', f.key))), { title: '홈에 보일 가공 시설' }),
      group([
        row({
          lead: badge({ icon: 'mouse-pointer-click', color: 'purple' }), title: '게임만 누르기', chevron: true,
          detail: '이 창이 있던 자리를 눌러도 게임이 눌려요 (F8)', onclick: () => M.invoke(CH.CLICKTHROUGH_TOGGLE),
        }),
      ], { title: '게임이 가려질 때' }),
      h('div', { class: 'actions' }, button('이 프로그램 끄기', askQuit, { tone: 'red', icon: 'power' })),
      h('p', { class: 'version', text: `mabi-overlay ${version}` }),
    ];
  }

  function askQuit() {
    const sheet = Sheet.show({
      title: '정말 끌까요?',
      build: () => [
        h('p', { class: 'sheet-text', text: '끄면 저절로 또 맡기기도 멈춰요. 잠깐 안 보이게만 하려면 숨기기를 누르세요.' }),
        h('div', { class: 'actions' }, button('그만두기', () => sheet.close()), button('끄기', () => M.invoke(CH.WINDOW_QUIT), { tone: 'red', icon: 'power' })),
      ],
    });
  }

  async function onshow() { info = await M.invoke(CH.APP_INFO); render(App.state); }

  function render({ config }) {
    if (!info) return;
    const { theme, size, notifyOnComplete, notifyOnJobDone, locked, visibleWidgets, visibleFacilities } = config;
    paint(box, { config: { theme, size, notifyOnComplete, notifyOnJobDone, locked, visibleWidgets, visibleFacilities }, ...info }, build);
  }

  M.on(CH.EV_DISPLAYS, () => { if (info) onshow(); });
  return { id: 'settings', title: '설정', icon: 'settings', mount, onshow, render };
})();

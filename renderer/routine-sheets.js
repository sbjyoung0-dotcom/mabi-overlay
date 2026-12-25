// 순서대로 하기: 홈에 만들어 둔 버튼 여러 개를 이어서 한 번에 시킨다. 만들고, 바꾸고, 시작하는 창.
window.RoutineSheets = (() => {
  const { h, icon, badge } = UI;
  const { button, group, row, stepper, empty } = Controls;
  const { JOB_KINDS, MAX_STEPS, MAX_LAPS, routineWings } = JobKinds;
  const { num, josa } = Friendly;
  const UNIT = { gather: '번', alter: '칸', craft: '번' };

  const nameOf = (r) => r.name.trim() || '순서대로 하기';
  const routines = () => App.state.config.routines;
  const save = (list) => App.save({ routines: list });
  const lookOf = (s) => ItemLook.lookOf(s.kind, s.displayName);

  // 순서에 넣을 수 있는 것: 홈에 만들어 둔 버튼 전부 + 다 되면 받기
  function choices() {
    const { config } = App.state;
    const mine = Object.entries(JOB_KINDS).flatMap(([kind, { favorites, amountKey }]) => config[favorites]
      .map((f) => ({ kind, displayName: f.displayName, ...(f.variant == null ? {} : { variant: f.variant }), amount: f[amountKey] })));
    return [...mine, { kind: 'collect' }];
  }

  const numbered = (s, i, extra) => {
    const { title, detail } = JobText.describeStep(s);
    return row({ lead: [h('span', { class: 'step-no', text: String(i + 1) }), badge(lookOf(s))], title, detail, ...extra });
  };

  // ---------- 만들기·바꾸기 ----------
  // index가 없으면 새로 만든다. 있는 것을 바꿀 때는 바꿀 때마다 저장한다.
  function edit(index = null) {
    const isNew = index === null;
    let draft = isNew ? { name: '', laps: 1, steps: [] } : routines()[index];
    const wings = h('p', { class: 'group-note' });
    const showWings = () => { wings.textContent = `모두 날개를 ${num(routineWings(draft))}개 써요.`; };
    const sheet = Sheet.show({ title: isNew ? '순서 만들기' : '순서 바꾸기', build });

    function change(patch) {
      draft = { ...draft, ...patch };
      if (!isNew) save(routines().map((r, i) => (i === index ? draft : r)));
      showWings();
    }

    // 이름을 쓰지 않으면 첫 번째 할 일로 짓는다
    const nameNow = () => draft.name.trim() || `${JobText.describeStep(draft.steps[0]).title}${draft.steps.length > 1 ? ` 외 ${draft.steps.length - 1}가지` : ''}`;

    function build() {
      showWings();
      return [
        h('label', { class: 'search' }, icon('pencil', 17), h('input', {
          type: 'text', placeholder: '이름 (예: 목재 만들기)', value: draft.name, maxlength: '20', spellcheck: 'false', oninput: (e) => change({ name: e.target.value }),
        })),
        draft.steps.length
          ? group(draft.steps.map((s, i) => numbered(s, i, { chevron: true, onclick: () => openStep(i) })), { title: '이 순서대로 해요', note: '누르면 횟수나 순서를 바꿀 수 있어요.' })
          : empty({ icon: 'list-ordered', title: '아래에서 차례대로 눌러 보세요', detail: '누른 순서대로 캐릭터가 하나씩 해요.' }),
        h('section', { class: 'group' }, h('h3', { text: '할 일 넣기' }), h('div', { class: 'chips' }, choices().map((s) => h('button', {
          class: 'chip', disabled: draft.steps.length >= MAX_STEPS, onclick: () => { change({ steps: [...draft.steps, s] }); sheet.draw(); },
        }, badge(lookOf(s), 20), JobText.describeStep(s).title)))),
        h('section', { class: 'group' }, h('div', { class: 'card' }, h('div', { class: 'field' }, h('b', { text: '몇 바퀴 할까요?' }),
          stepper({ value: draft.laps, max: MAX_LAPS, format: (n) => `${n}바퀴`, onchange: (laps) => change({ laps }) }))), wings),
        h('div', { class: 'actions' }, isNew
          ? [button('그만두기', () => sheet.close()), button('만들기', create, { tone: 'blue', disabled: draft.steps.length === 0 })]
          : [button('순서 지우기', remove, { tone: 'red', icon: 'trash-2' }), button('다 했어요', () => sheet.close(), { tone: 'blue' })]),
      ];
    }

    function openStep(i) {
      const s = draft.steps[i];
      const { max } = JOB_KINDS[s.kind] || {};
      const put = (steps) => { small.close(); change({ steps }); sheet.draw(); };
      const move = (by) => { const steps = draft.steps.filter((_, n) => n !== i); steps.splice(i + by, 0, draft.steps[i]); put(steps); };
      const small = Sheet.show({
        title: `${i + 1}번째 할 일`,
        build: () => [
          h('div', { class: 'ask' }, badge(lookOf(s), 60), h('h2', { text: JobText.describeStep(s).title })),
          max && group([h('div', { class: 'field' }, h('b', { text: s.kind === 'alter' ? '몇 칸 맡길까요?' : '몇 번 할까요?' }),
            stepper({ value: s.amount, max, format: (n) => `${n}${UNIT[s.kind]}`, onchange: (amount) => { change({ steps: draft.steps.map((x, n) => (n === i ? { ...x, amount } : x)) }); sheet.draw(); } }))]),
          h('div', { class: 'actions' },
            button('앞으로', () => move(-1), { icon: 'arrow-up', disabled: i === 0 }),
            button('뒤로', () => move(1), { icon: 'arrow-down', disabled: i === draft.steps.length - 1 })),
          h('div', { class: 'actions' },
            button('빼기', () => put(draft.steps.filter((_, n) => n !== i)), { tone: 'red', icon: 'trash-2' }),
            button('다 했어요', () => small.close(), { tone: 'blue' })),
        ],
      });
    }

    async function create() {
      const name = nameNow();
      sheet.close();
      await save([...routines(), { ...draft, name }]);
      Toast.show(`'${name}' 순서를 만들었어요`, 'good');
    }

    async function remove() {
      const before = routines();
      sheet.close();
      await save(before.filter((_, i) => i !== index));
      Toast.show(`'${nameOf(draft)}' 순서를 지웠어요`, 'info', { text: '되돌리기', onclick: () => save(before) });
    }
  }

  // ---------- 시작 ----------
  function ask(index) {
    if (App.isBusy()) { Toast.show('지금 하는 일이 끝나면 할 수 있어요'); return; }
    const r = routines()[index];
    const sheet = Sheet.show({
      title: '시작할까요?',
      build: () => [
        h('div', { class: 'ask' }, badge({ icon: 'list-ordered', color: 'purple' }, 60), h('h2', { text: `${josa(nameOf(r), '을/를')} 할까요?` }),
          h('p', { text: r.laps > 1 ? `아래 일을 차례대로, ${r.laps}바퀴 해요` : '아래 일을 차례대로 해요' })),
        group([StartSheet.wingsRow({ cost: routineWings(r), wings: App.state.status ? App.state.status.wings : null })]),
        r.steps.length > 0 && group(r.steps.map((s, i) => numbered(s, i))),
        h('div', { class: 'actions' }, button('그만두기', () => sheet.close()), button('시작하기', async () => {
          sheet.close();
          if (await App.startJob({ kind: 'routine', ...r })) Shell.go('home');
        }, { tone: 'green' })),
      ],
    });
  }

  return { nameOf, edit, ask };
})();

// 시작하기 전에 묻는 창: 무엇을 얼마나 하는지, 날개를 몇 개 쓰는지, 모자란 것은 없는지.
window.StartSheet = (() => {
  const M = window.mabi;
  const { h, icon, badge } = UI;
  const { button, group, row, loading } = Controls;
  const { JOB_KINDS } = JobKinds;
  const { num, when } = Friendly;

  function wingsRow({ cost, wings }) {
    const short = wings != null && wings < cost;
    return row({
      lead: badge({ icon: 'feather', color: 'teal' }),
      title: `정령의 날개 ${num(cost)}개를 써요`,
      detail: wings == null ? null : short ? `지금 ${num(wings)}개뿐이라 중간에 멈출 수 있어요` : `지금 ${num(wings)}개 있어요`,
    });
  }

  function ingredientRow(i, sheet) {
    const lack = i.need - i.have;
    const lines = [`${num(i.need)}개 필요해요 · ${num(i.have)}개 있어요`];
    for (const who of (i.holders || []).slice(0, 2)) lines.push(`${who.label} 캐릭터가 ${num(who.subtotal)}개 가지고 있어요 (${when(who.savedAt)})`);
    if (!i.enough && i.price) lines.push(`사면 약 ${num(i.price * lack)} 데카예요`);
    return row({
      lead: h('span', { class: `mark ${i.enough ? 'green' : 'orange'}` }, icon(i.enough ? 'check' : 'x', 16)),
      title: i.name,
      detail: lines.map((text) => h('span', { text })),
      end: i.way && h('button', { class: 'link', text: { gather: '모으러 가기', alter: '맡기러 가기' }[i.way.kind], onclick: () => { sheet.close(); getIngredient(i); } }),
    });
  }

  // 모자란 재료를 모자란 만큼 모으거나 맡긴다. 그것도 시작하기 전에 다시 묻는다.
  const getIngredient = ({ name, way }) => ask(way.kind, { displayName: name, [JOB_KINDS[way.kind].amountKey]: way.amount });

  function open(kind, fav) {
    const { displayName, variant = null } = fav;
    const amount = fav[JOB_KINDS[kind].amountKey];
    let plan = null;

    const sheet = Sheet.show({
      title: '시작할까요?',
      build: () => [
        h('div', { class: 'ask' },
          badge(ItemLook.lookOf(kind, displayName), 60),
          h('h2', { text: JobText.question(kind, displayName) }),
          h('p', { text: JobText.explainAmount(kind, amount, plan ? plan.yields : []) })),
        plan ? details() : loading('할 수 있는지 확인하고 있어요'),
        h('div', { class: 'actions' },
          button('그만두기', () => sheet.close()),
          plan && plan.canTry && button(plan.notice ? '그래도 해 보기' : '시작하기', start, { tone: plan.notice ? 'gray' : 'green' })),
      ],
    });

    function details() {
      return [
        plan.notice && h('div', { class: 'notice' }, icon('triangle-alert', 20), h('span', { text: Messages.explain(plan.notice) })),
        plan.canTry && group([
          wingsRow(plan),
          plan.successRate != null && row({
            lead: badge({ icon: 'star', color: 'yellow' }),
            title: `성공할 확률 ${plan.successRate}%`,
            detail: plan.criticalRate ? `대성공할 확률 ${plan.criticalRate}%` : null,
          }),
        ]),
        plan.ingredients.length > 0 && group(plan.ingredients.map((i) => ingredientRow(i, sheet)), {
          title: kind === 'craft' ? '재료' : '모자란 재료',
          note: noteFor(plan),
        }),
      ];
    }

    function noteFor(p) {
      if (!p.ingredients.some((i) => !i.enough)) return null;
      if (p.currentUnknown) return '지금 캐릭터가 누구인지 몰라서, 내 것이 섞여 있을 수 있어요.';
      return p.knownCharacters === 0 ? "다른 캐릭터로 접속해 '내 물건'을 한 번 열면, 그 캐릭터가 가진 것도 알려줄 수 있어요." : null;
    }

    async function start() {
      sheet.close();
      if (!(await App.startJob({ kind, displayName, variant, amount }))) return;
      Shell.go('home');
    }

    M.invoke(CH.JOB_CHECK, { kind, displayName, variant, amount }).then((p) => {
      plan = p;
      if (sheet.isOpen()) sheet.draw();
    });
  }

  // 버튼을 눌렀을 때. 바쁘면 창을 열지 않고 이유만 알려준다.
  function ask(kind, fav) {
    if (App.isBusy()) Toast.show('지금 하는 일이 끝나면 할 수 있어요');
    else open(kind, fav);
  }

  return { ask, wingsRow };
})();

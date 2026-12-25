// 내 물건: 모든 캐릭터의 가방과 창고에 무엇이 몇 개 있고, 팔면 얼마쯤인지
window.ItemsPage = (() => {
  const M = window.mabi;
  const { h, icon, badge } = UI;
  const { searchField, group, row, empty, loading } = Controls;
  const { num, when } = Friendly;
  const MAX_ROWS = 60;

  const fresh = App.createFreshness(60_000);
  let field; let topBox; let listBox;
  let found = { results: [], characters: [], liveJob: null, refreshedAt: null }; // 마지막으로 찾은 결과
  let worth = null;   // 값어치 { ok, total, kinds, rows, characters, at }
  let problem = null; // 새로 읽지 못한 이유
  let reading = false;

  function mount(root) {
    field = searchField({ placeholder: '찾을 물건 이름 (ㅂㅅ처럼 써도 돼요)', wait: 80, onsearch: search });
    topBox = h('div', { class: 'results' });
    listBox = h('div', { class: 'results' });
    root.append(field.node, topBox, listBox);
  }

  async function refresh() {
    if (reading) return;
    reading = true;
    if (!found.refreshedAt) listBox.replaceChildren(loading('가방과 창고를 보고 있어요'));
    const r = await M.invoke(CH.ITEMS_REFRESH);
    problem = r.ok ? null : r.message;
    worth = await M.invoke(CH.ITEMS_WORTH);
    fresh.mark(r.ok && worth.ok);
    reading = false;
    await search();
  }

  async function search() {
    const query = field.value();
    const r = await M.invoke(CH.ITEMS_SEARCH, { query });
    if (query !== field.value()) return; // 그 사이 글자를 더 썼다
    found = r;
    draw();
  }

  // ---------- 그리기 ----------
  function draw() {
    const searching = field.value().trim() !== '';
    const notice = (text) => h('div', { class: 'notice' }, icon('info', 20), h('span', { text }));
    topBox.replaceChildren(...[
      problem && notice(`${problem}. 예전에 적어 둔 것만 보여줄게요.`),
      found.jobUnknown && notice('지금 캐릭터가 누구인지 읽지 못했어요. 같은 물건이 두 번 보일 수 있어요.'),
      !searching && worth && worth.ok && worth.kinds > 0 && worthCard(),
      !searching && found.characters.length > 0 && group([charactersRow()]),
    ].filter(Boolean));
    listBox.replaceChildren(...(searching ? foundList() : worthList()).filter(Boolean));
  }

  const worthCard = () => h('div', { class: 'verdict plain' },
    h('span', { text: '모두 팔면' }), h('strong', { text: `약 ${num(worth.total)} 데카어치` }),
    h('small', { text: `팔 때 떼는 수수료 15%를 빼면 약 ${num(worth.total - Profit.feeOf(worth.total))} 데카예요` }));

  function charactersRow() {
    const me = found.characters.find((c) => c.job === found.liveJob);
    const others = found.characters.length - (me ? 1 : 0);
    return row({
      lead: badge({ icon: 'users', color: 'blue' }), title: '내 캐릭터', chevron: true, onclick: openCharacters,
      detail: me ? `지금은 ${me.label}${others ? ` · 다른 ${others}명은 예전에 적어 둔 것` : ''}` : `적어 둔 캐릭터 ${others}명`,
    });
  }

  // 누가 어디에 몇 개 갖고 있는지 한 줄씩
  function places(r) {
    const list = r.sources.map((s) => ({
      who: s.isLive ? `${s.label} (지금)` : `${s.label} (${when(s.savedAt)})`,
      where: [s.inventory && `가방 ${num(s.inventory)}`, s.storage && `개인 창고 ${num(s.storage)}`].filter(Boolean).join(' · '),
    }));
    if (r.account) list.push({ who: '공용 창고', where: num(r.account) });
    return list;
  }

  // 거래소에 값이 있는 것만 눌러서 자세히 볼 수 있다
  function openItem(r) {
    PriceSheet.open(r.displayName, { above: group(places(r).map((p) => row({ title: p.who, end: p.where })), { title: `모두 ${num(r.total)}개 있어요` }) });
  }
  const itemRow = (r, detail, end) => row({ title: r.displayName, detail, end, chevron: r.price !== null, onclick: r.price !== null ? () => openItem(r) : null });

  function foundList() {
    if (found.results.length === 0) return [empty({ icon: 'search', title: '가지고 있지 않아요', detail: '이름의 일부만 써도 찾을 수 있어요. 장비·옷·펫은 찾을 수 없어요.' })];
    return [group(found.results.slice(0, MAX_ROWS).map((r) => itemRow(r, places(r).map((p) => h('span', { text: `${p.who}: ${p.where}` })), h('b', { class: 'count', text: `${num(r.total)}개` }))))];
  }

  function worthList() {
    if (!worth) return [];
    if (!worth.ok) return [empty({ icon: 'backpack', title: '이름을 써서 찾아보세요', detail: `값어치는 지금 볼 수 없어요. ${worth.message}` })];
    if (worth.kinds === 0) return [empty({ icon: 'backpack', title: '무엇을 찾을까요?', detail: '가방, 개인 창고, 공용 창고를 한꺼번에 찾아요. 장비·옷·펫은 찾을 수 없어요.' })];
    const more = worth.kinds > worth.rows.length ? ` 모두 ${num(worth.kinds)}가지 중에 비싼 것 ${worth.rows.length}가지만 보여줘요.` : '';
    return [group(worth.rows.map((r) => itemRow(r, `${num(r.total)}개 · 하나에 ${num(r.price)} 데카`, h('b', { class: 'count', text: num(r.value) }))), {
      title: '비싼 것부터', note: `거래소의 가장 싼 값으로 셈했어요 (${when(worth.at)}). 팔 수 없게 묶인 물건도 들어 있을 수 있어요.${more}`,
    })];
  }

  // ---------- 캐릭터 이름 바꾸기·지우기 ----------
  function openCharacters() {
    const sheet = Sheet.show({
      title: '내 캐릭터',
      build: () => [
        group(found.characters.map((c) => {
          const value = worth && worth.ok ? worth.characters[c.job] : 0;
          return h('div', { class: 'row' },
            badge({ icon: 'user', color: c.job === found.liveJob ? 'green' : 'gray' }),
            h('span', { class: 'row-text' },
              h('input', { type: 'text', class: 'name-input', value: c.label, maxlength: '20', 'aria-label': '캐릭터 이름', onchange: (e) => rename(c, e.target.value.trim()), onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } }),
              h('span', { class: 'row-detail' }, h('span', { text: c.job === found.liveJob ? '지금 이 캐릭터예요' : `${when(c.savedAt)}에 적어 뒀어요` }), value > 0 && h('span', { text: `가진 것이 약 ${num(value)} 데카어치예요` }))),
            h('button', { class: 'round-btn small', title: '이 캐릭터 기록 지우기', onclick: () => forget(c) }, icon('trash-2', 15)));
        }), { note: '게임이 캐릭터 이름을 알려주지 않아서 직업으로 나눠요. 이름을 눌러 바꿀 수 있어요. 직업이 같은 캐릭터가 둘이면 나중에 본 것만 남아요.' }),
        h('p', { class: 'sheet-text', text: "다른 캐릭터로 접속해서 '내 물건'을 한 번 열면 여기에 생겨요. 공용 창고는 캐릭터 몫에 넣지 않아요." }),
      ],
    });
    async function apply(change) {
      await change;
      worth = await M.invoke(CH.ITEMS_WORTH);
      await search();
      if (!sheet.isOpen()) return;
      if (found.characters.length) sheet.draw(); else sheet.close();
    }
    const rename = (c, label) => { if (label && label !== c.label) apply(M.invoke(CH.ITEMS_RENAME, { job: c.job, label })); };
    const forget = (c) => apply(M.invoke(CH.ITEMS_FORGET, { job: c.job }));
  }

  const render = () => { if (fresh.isStale()) refresh(); };
  return { id: 'items', title: '내 물건', icon: 'backpack', mount, render, onshow: () => field.focus() };
})();

// 아래에서 올라오는 창과 잠깐 뜨는 알림
window.Sheet = (() => {
  const { h, icon } = UI;
  const root = document.getElementById('sheets');
  const open = []; // 열린 순서대로

  // build(sheet)는 내용(노드나 배열)을 돌려준다. sheet.draw()로 다시 그리고 sheet.close()로 닫는다.
  function show({ title, build, onclose }) {
    const body = h('div', { class: 'sheet-body' });
    const layer = h('div', { class: 'sheet-layer', onclick: (e) => { if (e.target === layer) api.close(); } },
      h('div', { class: 'sheet', role: 'dialog', 'aria-label': title },
        h('div', { class: 'sheet-head' },
          h('h2', { text: title || '' }),
          h('button', { class: 'round-btn', title: '닫기', onclick: () => api.close() }, icon('x', 18))),
        body));
    const api = {
      isOpen: () => open.includes(api),
      draw(next = build) {
        build = next;
        body.replaceChildren(...[build(api)].flat(Infinity).filter(Boolean));
      },
      close() {
        if (!api.isOpen()) return;
        open.splice(open.indexOf(api), 1);
        layer.classList.add('closing');
        setTimeout(() => layer.remove(), 180);
        if (onclose) onclose();
      },
    };
    open.push(api);
    Toast.stepAside();
    root.append(layer);
    api.draw();
    return api;
  }

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open.length) open.at(-1).close(); });

  return { show, isAnyOpen: () => open.length > 0, closeAll: () => { for (const s of [...open]) s.close(); } };
})();

window.Toast = (() => {
  const { h, icon } = UI;
  const root = document.getElementById('toasts');
  const ICON = { good: 'check', bad: 'triangle-alert', info: 'info' };

  // action: { text, onclick } — 되돌리기 같은 한 가지 일
  function show(text, tone = 'info', action) {
    const node = h('div', { class: `toast ${tone}` }, icon(ICON[tone], 18), h('span', { text }),
      action && h('button', { text: action.text, onclick: () => { node.remove(); action.onclick(); } }));
    root.replaceChildren(node); // 한 번에 하나만
    setTimeout(() => node.remove(), action ? 7000 : 4000);
  }

  // 창이 새로 열리면 내용을 가리지 않게 비킨다. '되돌리기'가 있는 알림은 누를 수 있게 둔다.
  const stepAside = () => { const node = root.firstElementChild; if (node && !node.querySelector('button')) node.remove(); };
  return { show, stepAside };
})();

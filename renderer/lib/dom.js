// 화면 조각을 만드는 기본 도구. 다른 스크립트가 window.UI로 쓴다.
window.UI = (() => {
  const PRESS_LIMIT_MS = 1500;

  // h('button', { class: 'btn', text: '받기', onclick: fn }, 자식...)
  function h(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : value);
    }
    node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
    return node;
  }

  function icon(name, size = 20) {
    const box = h('span', { class: 'icon', 'aria-hidden': 'true', style: `width:${size}px;height:${size}px` });
    box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${window.ICONS[name]}</svg>`;
    return box;
  }

  // 색 바탕의 둥근 네모 그림 (아이폰 설정 화면처럼)
  function badge({ icon: name, color }, size = 34) {
    return h('span', { class: `badge ${color}`, style: `width:${size}px;height:${size}px` }, icon(name, Math.round(size * 0.58)));
  }

  // 누르고 있는 동안 버튼이 새것으로 바뀌면 클릭이 사라진다. 손을 뗄 때까지 다시 그리기를 미룬다.
  let pressedAt = 0;
  const waiting = new Map(); // 상자 → 미뤄 둔 다시 그리기
  function flush() {
    pressedAt = 0;
    const runs = [...waiting.values()];
    waiting.clear();
    for (const run of runs) run();
  }
  document.addEventListener('pointerdown', () => { pressedAt = Date.now(); setTimeout(flush, PRESS_LIMIT_MS); }, true);
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => setTimeout(flush), true);

  // 보여줄 내용(view)이 그대로면 다시 그리지 않는다.
  const painted = new WeakMap();
  function paint(box, view, build) {
    const key = JSON.stringify(view);
    if (painted.get(box) === key) { waiting.delete(box); return; }
    if (pressedAt && Date.now() - pressedAt < PRESS_LIMIT_MS) { waiting.set(box, () => paint(box, view, build)); return; }
    painted.set(box, key);
    box.replaceChildren(...[build(view)].flat(Infinity).filter(Boolean));
  }

  return { h, icon, badge, paint };
})();

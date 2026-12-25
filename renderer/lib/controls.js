// 여러 화면이 함께 쓰는 단추·스위치·목록
window.Controls = (() => {
  const { h, icon, badge } = UI;

  function button(text, onclick, { tone = 'gray', icon: name, disabled } = {}) {
    return h('button', { class: `btn ${tone}`, onclick, disabled }, name && icon(name, 18), text);
  }

  // − 3번 +  : 누르고 있으면 계속 바뀐다
  function stepper({ value, min = 1, max, format, onchange }) {
    let now = value;
    const label = h('span', { class: 'stepper-value', 'aria-live': 'polite' });
    const buttons = [-1, 1].map((step) => {
      let timer = null;
      const stop = () => { clearTimeout(timer); timer = null; };
      const move = () => set(now + step);
      const repeat = (wait) => { timer = setTimeout(() => { move(); repeat(90); }, wait); };
      return h('button', {
        class: 'stepper-btn', title: step < 0 ? '하나 줄이기' : '하나 늘리기',
        onpointerdown: () => { move(); repeat(450); }, onpointerup: stop, onpointerleave: stop, onpointercancel: stop,
        onclick: (e) => { if (e.detail === 0) move(); }, // 키보드로 눌렀을 때
      }, icon(step < 0 ? 'minus' : 'plus', 20));
    });
    function show() {
      label.textContent = format(now);
      buttons[0].disabled = now <= min;
      buttons[1].disabled = now >= max;
    }
    function set(next) {
      const fixed = Math.max(min, Math.min(max, next));
      if (fixed === now) return;
      now = fixed;
      show();
      onchange(now);
    }
    show();
    return h('div', { class: 'stepper' }, buttons[0], label, buttons[1]);
  }

  function toggle(on, onchange, name) {
    const node = h('button', {
      class: 'switch', role: 'switch', 'aria-checked': String(!!on), 'aria-label': name,
      onclick: (e) => {
        e.stopPropagation();
        const next = node.getAttribute('aria-checked') !== 'true';
        node.setAttribute('aria-checked', String(next));
        onchange(next);
      },
    });
    return node;
  }

  // 여러 개 중 하나 고르기: options [{ value, label, icon }]
  function segmented(value, options, onchange) {
    const box = h('div', { class: 'segmented', role: 'radiogroup' });
    for (const o of options) {
      box.append(h('button', {
        role: 'radio', 'aria-checked': String(o.value === value),
        onclick: (e) => {
          for (const b of box.children) b.setAttribute('aria-checked', String(b === e.currentTarget));
          onchange(o.value);
        },
      }, o.icon && icon(o.icon, 16), o.label));
    }
    return box;
  }

  // 옆으로 넘기는 단추 줄: items [{ value, label, icon }]
  function chips(value, items, onpick) {
    return h('div', { class: 'chips' }, items.map((i) => h('button', {
      class: 'chip', 'aria-pressed': String(i.value === value), onclick: () => onpick(i.value),
    }, i.icon && icon(i.icon, 15), i.label)));
  }

  function searchField({ placeholder, value = '', wait = 0, onsearch }) {
    let timer = null;
    const input = h('input', { type: 'text', placeholder, spellcheck: 'false', maxlength: '40' });
    const clear = h('button', { class: 'search-clear', title: '지우기', hidden: !value, onclick: () => { api.set(''); input.focus(); } }, icon('x', 14));
    const run = () => { clear.hidden = !input.value; onsearch(input.value); };
    input.value = value;
    input.addEventListener('input', () => {
      clear.hidden = !input.value;
      clearTimeout(timer);
      timer = setTimeout(run, wait);
    });
    const api = {
      node: h('label', { class: 'search' }, icon('search', 18), input, clear),
      value: () => input.value,
      set(text) { clearTimeout(timer); input.value = text; run(); },
      focus: () => input.focus(),
    };
    return api;
  }

  // 아이폰 설정처럼 한 묶음으로 보이는 목록
  function group(rows, { title, note } = {}) {
    return h('section', { class: 'group' },
      title && h('h3', { text: title }),
      h('div', { class: 'card' }, rows),
      note && h('p', { class: 'group-note', text: note }));
  }

  // 목록 한 줄. onclick이 있으면 누를 수 있는 줄이 된다.
  function row({ lead, title, detail, end, onclick, chevron, muted }) {
    return h(onclick ? 'button' : 'div', { class: `row${muted ? ' muted' : ''}`, onclick },
      lead,
      h('span', { class: 'row-text' }, h('span', { class: 'row-title', text: title }), detail && h('span', { class: 'row-detail' }, detail)),
      end && h('span', { class: 'row-end' }, end),
      chevron && icon('chevron-right', 18));
  }

  // 동그란 진행 표시
  function ring(ratio, color, size = 58) {
    const r = 24;
    const length = 2 * Math.PI * r;
    const filled = length * Math.max(0, Math.min(1, ratio));
    const box = h('span', { class: `ring ${color}`, style: `width:${size}px;height:${size}px` });
    // 0일 때도 그리면 둥근 끝이 점으로 보인다
    const on = filled ? `<circle class="ring-on" cx="29" cy="29" r="${r}" stroke-dasharray="${filled} ${length}" transform="rotate(-90 29 29)"/>` : '';
    box.innerHTML = `<svg viewBox="0 0 58 58"><circle cx="29" cy="29" r="${r}"/>${on}</svg>`;
    return box;
  }

  // 이어지는 일들을 작은 그림으로: steps [{ kind, displayName, state }] — state는 done·now·later 가운데 하나(없어도 된다)
  function chain(steps) {
    return h('span', { class: 'chain' }, steps.map((s, i) => [
      i > 0 && icon('chevron-right', 13),
      h('span', { class: `chain-step ${s.state || ''}`, title: s.displayName || '다 되면 받기' }, badge(ItemLook.lookOf(s.kind, s.displayName), 24)),
    ]));
  }

  // 비어 있거나 볼 수 없을 때: 큰 그림 + 한 문장 + (할 수 있는 일)
  function empty({ icon: name, title, detail, action }) {
    return h('div', { class: 'empty' }, icon(name, 40), h('b', { text: title }), detail && h('p', { text: detail }), action);
  }

  const loading = (text = '불러오고 있어요') => h('div', { class: 'empty' }, h('span', { class: 'spinner' }), h('p', { text }));

  return { button, stepper, toggle, segmented, chips, searchField, group, row, ring, chain, empty, loading };
})();

(function (root) {
  'use strict';
  const inNode = typeof module !== 'undefined' && module.exports;
  const { josa, num } = inNode ? require('./friendly') : root.Friendly;
  const { PER_GATHER } = inNode ? require('./job-kinds') : root.JobKinds;

  // 버튼에 적는 짧은 양
  const AMOUNT = {
    gather: (n) => `${num(n * PER_GATHER)}개까지`,
    alter: (n) => `${n}칸`,
    craft: (n) => `${n}번`,
  };

  // 시작 전에 묻는 말
  function question(kind, name) {
    const verb = { gather: '모을까요?', alter: '맡길까요?', craft: '만들까요?' }[kind];
    return `${josa(name, '을/를')} ${verb}`;
  }

  // yields: 한 번에 나오는 개수. 이름이 같은 가공이 여럿이면 여러 개가 온다.
  function explainAmount(kind, amount, yields = []) {
    if (kind === 'gather') return amount === 1 ? '최대 100개를 모아요' : `한 번에 100개씩, ${amount}번 모아요`;
    const each = yields.map((y) => `${num(y)}개`).join(' 또는 ');
    if (kind === 'alter') return each ? `${amount}칸 맡겨요. 한 칸에 ${josa(each, '이/가')} 나와요` : `${amount}칸 맡겨요`;
    return yields.length === 1 ? `${amount}번 만들면 ${josa(`${num(yields[0] * amount)}개`, '이/가')} 나와요` : `${amount}번 만들어요`;
  }

  // 순서대로 하기의 한 줄
  function describeStep({ kind, displayName, amount }) {
    if (kind === 'collect') return { title: '다 되면 받기', detail: '앞에서 맡긴 것이 다 될 때까지 기다려요' };
    return { title: displayName, detail: { gather: `100개씩 ${amount}번 모으기`, alter: `${amount}칸 맡기기`, craft: `${amount}번 만들기` }[kind] };
  }

  const show = (tone, title, detail = '') => ({ tone, title, detail });

  // 하고 있는 일 → 화면에 보여줄 문장. ratio는 막대 길이(0~1), 알 수 없으면 null.
  const WORKING = {
    gather: (j) => ({
      title: `${josa(j.displayName, '을/를')} 모으고 있어요`,
      detail: `${j.repeat}번 중 ${Math.max(1, j.i)}번째${j.gainedTotal ? ` · ${num(j.gainedTotal)}개 모았어요` : ''}`,
      ratio: (j.status === 'iteration_done' ? j.i : Math.max(0, j.i - 1)) / j.repeat,
      short: `${j.displayName} ${Math.max(1, j.i)}/${j.repeat}`,
      stopping: j.status === 'stopping',
      note: j.lastMessage,
    }),
    alter: (j) => ({
      title: `${josa(j.displayName, '을/를')} 맡기고 있어요`,
      detail: `${j.count}칸 중 ${j.registered}칸 맡겼어요`,
      ratio: j.registered / j.count,
      short: `${j.displayName} ${j.registered}/${j.count}`,
      stopping: j.stopping, note: j.note,
    }),
    craft: (j) => ({
      title: `${josa(j.displayName, '을/를')} 만들고 있어요`,
      detail: '캐릭터가 알아서 가서 만들고 받아요',
      ratio: null,
      short: `${j.displayName} 만드는 중`,
      stopping: j.status === 'stopping', note: j.lastMessage,
    }),
    collect: (j) => ({
      title: '다 된 것을 받고 있어요', detail: '캐릭터가 시설로 가고 있어요', ratio: null, short: '받는 중',
      stopping: j.stopping, note: j.note,
    }),
    auto: (j) => ({
      title: j.index ? `${josa(j.displayName, '을/를')} 다시 맡기고 있어요` : `다 된 ${josa(j.displayName, '을/를')} 받고 있어요`,
      detail: j.index ? `${j.count}칸 중 ${j.index}칸 맡겼어요` : '저절로 또 맡기기가 켜져 있어요',
      ratio: j.index ? j.index / j.count : null,
      short: '저절로 맡기는 중',
      stopping: j.type === 'stopping', note: j.note,
    }),
  };

  const HOLD = { loading: '게임 화면이 다 바뀌면 이어서 할게요', not_in_field: '던전 같은 곳에서 나오면 이어서 할게요', blocked: '게임에 열린 창을 닫으면 이어서 할게요' };

  // 순서대로 하기: 지금 하는 일의 문장을 그대로 쓰고, 몇 번째인지(above, chain)를 덧붙인다.
  WORKING.routine = (j) => {
    const place = `${j.index + 1}/${j.steps.length}`;
    let now = { title: '다음 일을 준비하고 있어요', detail: '', ratio: null, short: '준비하는 중' };
    if (j.hold) now = { title: '잠깐 기다리고 있어요', detail: HOLD[j.hold], ratio: null, short: '기다리는 중' };
    else if (j.step) now = WORKING[j.step.kind](j.step);
    else if (j.waiting) now = { title: '가공이 다 되길 기다리고 있어요', detail: `${j.waiting}칸 남았어요. 그동안 게임을 해도 돼요`, ratio: null, short: '가공 기다리는 중' };
    return {
      ...now, stopping: j.stopping || now.stopping, short: `${place} ${now.short}`,
      above: `${j.name}${j.laps > 1 ? ` · ${j.laps}바퀴 중 ${j.lap}바퀴째` : ''}`,
      chain: j.steps.map((s, i) => ({ kind: s.kind, displayName: s.displayName, state: i < j.index ? 'done' : i === j.index ? 'now' : 'later' })),
    };
  };

  function describeWork(job) {
    const w = WORKING[job.kind](job);
    if (!w.stopping) return { tone: 'work', ...w, note: w.note || '' };
    return { ...w, tone: 'work', title: '멈추고 있어요', detail: w.note || '조금만 기다려 주세요', note: '' };
  }

  // 끝난 일 → 남겨 둘 소식. 알릴 것이 없으면 null.
  const DONE = {
    gather(j) {
      const got = j.gainedTotal ? `${josa(`${j.displayName} ${num(j.gainedTotal)}개`, '을/를')} 모았어요` : '';
      if (j.reason === 'completed') return show('good', got ? `${got}!` : '다 했어요!');
      if (j.reason === 'user_stop') return show('info', '멈췄어요', got);
      if (j.reason === 'started') return show('info', '낚시를 시작했어요', j.message);
      return show('bad', j.message, got && `그때까지 ${got}`);
    },
    alter(j) {
      const put = j.registered ? `${josa(j.displayName, '을/를')} ${j.registered}칸 맡겼어요` : '';
      if (!j.stoppedReason) return show('good', `${put}!`);
      if (j.stoppedReason === 'user_stop') return show('info', '멈췄어요', put);
      return show('bad', j.stoppedMessage, put && `그 전에 ${put}`);
    },
    craft(j) {
      if (j.ok) return show('good', `${josa(j.displayName, '을/를')} 다 만들었어요!`);
      return j.reason === 'user_stop' ? show('info', '멈췄어요') : show('bad', j.message, j.displayName);
    },
    collect(j) {
      if (j.ok) return show('good', j.collected ? `${j.collected}칸을 받았어요!` : '다 받았어요!');
      return j.reason === 'user_stop' ? show('info', '멈췄어요') : show('bad', j.message);
    },
    auto(j) {
      if (j.problems.length) {
        const p = j.problems[0];
        return show('bad', `${p.displayName}: ${p.message}`, p.disabled ? '세 번이나 안 돼서 저절로 맡기기를 껐어요' : '조금 뒤에 다시 해 볼게요');
      }
      if (j.autoPaused) return show('info', '저절로 맡기기를 쉬고 있어요', '다시 하려면 스위치를 켜 주세요');
      return j.requeued ? show('good', `${j.collected}칸을 받고 ${j.requeued}칸을 다시 맡겼어요`) : null;
    },
  };

  DONE.routine = (j) => {
    const total = j.steps.length * j.laps;
    const count = `${total}가지 중 ${j.done}가지를 했어요`;
    if (j.reason === 'user_stop') return show('info', '멈췄어요', j.done ? count : '');
    if (j.reason !== 'completed') return show('bad', j.message, `${j.name}: ${count}`);
    if (j.problems.length === 0) return show('good', `${josa(j.name, '을/를')} 모두 했어요!`, j.laps > 1 ? `${j.laps}바퀴 돌았어요` : '');
    const p = j.problems[0];
    const more = j.problems.length > 1 ? ` (그 밖에 ${j.problems.length - 1}가지 더)` : '';
    return show('bad', `${j.name}: ${count}`, `${p.displayName || '받기'}: ${p.message}${more}`);
  };

  const describeDone = (job) => DONE[job.kind](job);

  const api = { AMOUNT, question, explainAmount, describeStep, describeWork, describeDone };
  if (inNode) module.exports = api;
  else root.JobText = api;
})(typeof window !== 'undefined' ? window : globalThis);

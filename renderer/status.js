// "지금 무슨 일이 일어나고 있는지"를 한 문장으로. 홈의 맨 위 카드와 작은 막대가 함께 쓴다.
window.Status = (() => {
  const { FACILITIES, SLOTS } = Facilities;
  const isDone = (w) => w.IsCompleted === true || w.State === 'Completed';

  const HELP = {
    game_off: { title: '게임을 켜 주세요', steps: ['마비노기 모바일을 켜요', '캐릭터를 골라 게임에 들어가요', '조금 기다리면 저절로 연결돼요'] },
    option_off: {
      title: 'AI 커넥터를 켜 주세요',
      steps: ['게임에서 환경설정을 열어요', "'게임' 메뉴를 눌러요", "'마비노기 모바일 AI 커넥터'를 켜요"],
      note: '7일 동안 쓰지 않으면 저절로 꺼져요. 그럴 땐 다시 켜면 돼요.',
    },
    cli_missing: {
      title: '게임을 찾지 못했어요',
      steps: ['마비노기 모바일 PC판을 설치해요', "게임의 환경설정 → 게임에서 '마비노기 모바일 AI 커넥터'를 켜요", '이 프로그램을 껐다가 다시 켜요'],
    },
  };
  const HELP_ETC = { title: '연결이 잘 안 돼요', steps: ['게임이 최신인지 확인해요', '게임을 껐다가 다시 켜요'] };

  // 캐릭터가 오래 일하는 동안에는 새 소식을 받지 못한다 → 마지막으로 들은 시간에서 흐른 만큼 뺀다.
  function secondsLeft(work, works, now) {
    return Math.max(0, work.RemainingSeconds - (now - works.fetchedAt) / 1000);
  }

  function facilities({ works, config }, now) {
    return FACILITIES.filter((f) => config.visibleFacilities[f.key] !== false).map((f) => {
      const list = works ? works.groups[f.key].works : [];
      const done = list.filter(isDone);
      const current = list.find((w) => w.State === 'InProgress');
      const slots = list.map((w) => (isDone(w) ? 'done' : w === current ? 'work' : 'wait'));
      while (slots.length < SLOTS) slots.push('none');
      let text = '비어 있어요';
      if (!works) text = '…';
      else if (current) text = Friendly.remain(secondsLeft(current, works, now));
      else if (list.length > done.length) text = '기다리는 중';
      // names: 무엇이 들어 있는지 (마우스를 올리면 보인다)
      return { key: f.key, name: f.short, slots, done: done.length, collect: done.length ? done[0].DisplayName : null, text, names: [...new Set(list.map((w) => w.DisplayName))] };
    });
  }

  function view(state, now = Date.now()) {
    const { conn, job } = state;
    if (job) return { icon: 'hourglass', color: 'blue', ...JobText.describeWork(job), stoppable: true };
    if (!conn) return { tone: 'wait', icon: 'search', color: 'gray', title: '게임을 찾고 있어요', detail: '잠깐만 기다려 주세요', short: '게임 찾는 중' };
    if (!conn.connected) {
      const help = HELP[conn.reason] || HELP_ETC;
      return { tone: 'help', icon: 'unplug', color: 'orange', short: help.title, ...help };
    }
    const done = facilities(state, now).reduce((sum, f) => sum + f.done, 0);
    if (done) return { tone: 'good', icon: 'party-popper', color: 'green', title: `${done}칸이 다 됐어요!`, detail: '초록색 받기 버튼을 눌러 보세요', short: `${done}칸 다 됐어요!` };
    return { tone: 'ready', icon: 'check', color: 'green', title: '준비됐어요', detail: '버튼을 누르면 캐릭터가 알아서 해요', short: '준비됐어요' };
  }

  return { view, facilities };
})();

// 화면 전체가 함께 보는 상태. 바뀌면 다음 화면 갱신 때 한 번만 다시 그린다.
window.App = (() => {
  const M = window.mabi;
  const TICK_MS = 5000;       // 남은 시간처럼 시계에 따라 바뀌는 글자
  const STATUS_MS = 30_000;   // 날개·가방

  const state = {
    config: null,
    conn: null,        // { connected, reason }
    works: null,       // 가공 시설 현황 (EV_ALTERING)
    status: null,      // { wings, weight }
    job: null,         // 지금 하는 일 (EV_JOB)
    news: {},          // 일의 종류 → 마지막 결과 { tone, title, detail, at }
    autoPaused: false, // 저절로 또 맡기기를 쉬는 중인지
    through: false,    // 게임만 누르기
  };

  const listeners = new Set();
  let scheduled = false;
  function changed() {
    if (scheduled || !state.config) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; for (const fn of listeners) fn(state); });
  }
  function set(patch) { Object.assign(state, patch); changed(); }

  async function save(patch) { set({ config: await M.invoke(CH.CONFIG_SET, patch) }); }

  async function refreshStatus() {
    const status = await M.invoke(CH.STATUS_GET);
    if (status) set({ status }); // 캐릭터가 바쁘면 null → 아까 값을 그대로 둔다
  }

  const isBusy = () => state.job !== null;

  // 게임에서 읽어 온 것을 언제 다시 읽을지: 오래됐을 때, 또는 못 읽었는데 그 뒤로 연결이나 하는 일이 바뀌었을 때.
  function createFreshness(maxAgeMs) {
    const situation = () => `${isBusy()} ${!!state.conn && state.conn.connected}`;
    let at = 0;
    let failedIn = null; // 못 읽었을 때의 형편
    return {
      isStale: () => Date.now() - at > maxAgeMs || (failedIn !== null && failedIn !== situation()),
      mark(ok) { at = Date.now(); failedIn = ok ? null : situation(); },
    };
  }

  // 캐릭터를 움직이는 일. 시작하지 못하면 이유를 알려준다.
  async function startJob(job) {
    if (isBusy()) { Toast.show('지금 하는 일이 끝나면 할 수 있어요'); return false; }
    const r = await M.invoke(CH.JOB_START, job);
    if (!r.ok) Toast.show(r.message, 'bad');
    return r.ok;
  }

  function onJob(job) {
    if (job.running) { set({ job }); return; }
    const result = JobText.describeDone(job);
    const news = { ...state.news };
    delete news[job.kind];
    // 받기는 바로 눈앞에서 끝나므로 잠깐만 알린다. 나머지는 자리를 비웠을 수 있어 남겨 둔다.
    if (result && job.kind === 'collect' && result.tone !== 'bad') Toast.show(result.title, result.tone);
    else if (result) news[job.kind] = { ...result, at: Date.now() };
    set({ job: null, news, ...(job.kind === 'auto' ? { autoPaused: job.autoPaused } : {}) });
    refreshStatus();
  }

  function dismissNews(kind) {
    const news = { ...state.news };
    delete news[kind];
    set({ news });
  }

  async function pauseAuto(paused) { set({ autoPaused: await M.invoke(CH.AUTO_PAUSE, paused) }); }

  async function load() {
    M.on(CH.EV_CONN, (conn) => { const back = conn.connected && !(state.conn && state.conn.connected); set({ conn }); if (back) refreshStatus(); });
    M.on(CH.EV_ALTERING, (works) => set({ works }));
    M.on(CH.EV_JOB, onJob);
    M.on(CH.EV_CONFIG, (config) => set({ config }));
    M.on(CH.EV_CLICKTHROUGH, (through) => set({ through }));
    state.config = await M.invoke(CH.CONFIG_GET);
    changed();
    setInterval(changed, TICK_MS);
    setInterval(refreshStatus, STATUS_MS);
  }

  return {
    state, set, save, load, startJob, isBusy, dismissNews, pauseAuto, createFreshness,
    onChange: (fn) => listeners.add(fn),
    stopJob: () => M.invoke(CH.JOB_STOP),
  };
})();

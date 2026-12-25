(function (root) {
  'use strict';
  // 버튼으로 시킬 수 있는 세 가지 일. 저장되는 이름(repeat 등)은 v0.3부터 쓰던 것 그대로 둔다.
  const JOB_KINDS = {
    gather: { favorites: 'gatherFavorites', amountKey: 'repeat', max: 20, initial: 10 },      // 100개씩 몇 번
    alter: { favorites: 'alterFavorites', amountKey: 'count', max: 7, initial: 6 },           // 시설에 몇 칸
    craft: { favorites: 'craftFavorites', amountKey: 'craftCount', max: 99, initial: 1 },     // 몇 번 만들기
  };
  const PER_GATHER = 100;   // 채집을 한 번 부탁하면 모으는 개수
  const WINGS_PER_CALL = 5; // 게임에 한 번 부탁할 때마다 드는 정령의 날개
  const MAX_STEPS = 12;     // 순서 하나에 넣을 수 있는 일
  const MAX_LAPS = 20;

  function clampAmount(kind, value) {
    const { max, initial } = JOB_KINDS[kind];
    const n = Math.floor(Number(value));
    return Number.isFinite(n) ? Math.max(1, Math.min(max, n)) : initial;
  }

  // 제작은 몇 번을 만들어도 한 번만 부탁한다. 받기는 날개가 들지 않는다.
  const wingsFor = (kind, amount) => ({ gather: amount, alter: amount, craft: 1, collect: 0 }[kind] * WINGS_PER_CALL);
  const routineWings = ({ steps, laps }) => laps * steps.reduce((sum, s) => sum + wingsFor(s.kind, s.amount), 0);

  // 순서대로 하기: { name, laps, steps: [{ kind, displayName, variant?, amount }] }
  function cleanRoutine({ name, laps, steps }) {
    return {
      name: String(name || '').trim() || '순서대로 하기',
      laps: Math.max(1, Math.min(MAX_LAPS, Math.floor(Number(laps)) || 1)),
      steps: (Array.isArray(steps) ? steps : []).slice(0, MAX_STEPS).filter((s) => s && (s.kind === 'collect' || (JOB_KINDS[s.kind] && s.displayName)))
        .map((s) => (s.kind === 'collect' ? { kind: 'collect' }
          : { kind: s.kind, displayName: s.displayName, ...(s.variant == null ? {} : { variant: s.variant }), amount: clampAmount(s.kind, s.amount) })),
    };
  }

  const api = { JOB_KINDS, PER_GATHER, WINGS_PER_CALL, MAX_STEPS, MAX_LAPS, clampAmount, wingsFor, routineWings, cleanRoutine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.JobKinds = api;
})(typeof window !== 'undefined' ? window : globalThis);

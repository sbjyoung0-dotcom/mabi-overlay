'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGuideService } = require('../main/guide-service');
const { createFakeGame } = require('./helpers/fake-game');

// 2026-12-25 실제 응답에서 줄인 것. 잠긴 줄은 설명서의 모양을 따랐다.
const BODY = { Contents: [
  { Target: '던전과 사냥터', DayType: 'Daily', IsUnlocked: true, IsCompleted: false, OwnedAmount: 50 },
  { Target: '요일 던전', DayType: 'Daily', IsUnlocked: true, IsCompleted: true, RemainingCount: 0, MaxCount: 1 },
  { Target: '심층 던전', DayType: 'Daily', IsUnlocked: true, IsCompleted: false, OwnedAmount: 11 },
  { Target: '어비스', DayType: 'Weekly', IsUnlocked: true, IsCompleted: true, RemainingCount: 0, MaxCount: 3 },
  { Target: '레이드', DayType: 'Weekly', IsUnlocked: false, UnlockHint: '65레벨에 열려요' },
  { Target: '뱅가드 브리치', DayType: 'Weekly', IsUnlocked: true, IsCompleted: false, RemainingCount: 1 },
] };

test('오늘/이번 주로 나누고, 할 것 → 다 한 것 → 잠긴 것 순서로', async () => {
  const { read } = createFakeGame({ get_growth_guide: { status: 'accepted', body: BODY } });
  const g = await createGuideService({ read }).get();
  assert.deepEqual(g.daily.list.map((e) => e.name), ['던전과 사냥터', '심층 던전', '요일 던전']);
  assert.deepEqual(g.weekly.list.map((e) => e.name), ['뱅가드 브리치', '어비스', '레이드']);
  assert.deepEqual([g.daily.done, g.daily.total], [1, 3]);
  assert.deepEqual([g.weekly.done, g.weekly.total], [1, 2]); // 잠긴 것은 세지 않는다
});

test('횟수 대신 입장 재료를 주는 곳은 재료 이름을 붙인다', async () => {
  const { read } = createFakeGame({ get_growth_guide: { status: 'accepted', body: BODY } });
  const { daily, weekly } = await createGuideService({ read }).get();
  assert.deepEqual(daily.list.map((e) => e.entryItem), [{ name: '은동전', count: 50 }, { name: '마족 공물', count: 11 }, null]);
  assert.deepEqual([weekly.list[0].remaining, weekly.list[0].max], [1, null]);
  assert.deepEqual([weekly.list[2].locked, weekly.list[2].hint], [true, '65레벨에 열려요']);
});

test('아직 열리지 않았으면 여는 방법을 함께 알려준다', async () => {
  const { read } = createFakeGame({ get_growth_guide: { status: 'rejected', body: { error: 'guide_locked', unlockHint: '메인 퀘스트를 더 해요' } } });
  const g = await createGuideService({ read }).get();
  assert.deepEqual([g.ok, g.reason, g.hint], [false, 'guide_locked', '메인 퀘스트를 더 해요']);
});

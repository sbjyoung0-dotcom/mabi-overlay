(function (root) {
  'use strict';
  // 숫자·시간·조사를 읽기 쉬운 말로 바꾸는 순수 함수 모음.

  // 받침 소리로 끝나는 글자: L·M·N·R(엘·엠·엔·알), 0·1·3·6·7·8(영·일·삼·육·칠·팔)
  const BATCHIM_CHARS = 'lmnr013678';

  // "철괴(철 광석)"처럼 괄호로 끝나면 괄호 앞 글자를 본다.
  function endsWithBatchim(word) {
    const base = String(word || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
    if (!base) return false;
    const ch = base.slice(-1);
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
    return BATCHIM_CHARS.includes(ch.toLowerCase());
  }

  // josa('통나무', '을/를') → '통나무를'
  function josa(word, pair) {
    const [withBatchim, without] = pair.split('/');
    return `${word}${endsWithBatchim(word) ? withBatchim : without}`;
  }

  function num(n) {
    return (Number(n) || 0).toLocaleString('ko-KR');
  }

  // 남은 시간. 1분이 넘으면 분까지만 보여준다(초 단위로 계속 바뀌면 읽기 어렵다).
  function remain(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s === 0) return '곧 끝나요';
    if (s < 60) return `${s}초 남음`;
    const min = Math.ceil(s / 60);
    if (min < 60) return `${min}분 남음`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m === 0 ? `${h}시간 남음` : `${h}시간 ${m}분 남음`;
  }

  // 언제 적어 둔 기록인지. 며칠 지난 수치를 지금 값으로 착각하지 않게 한다.
  function when(ms, nowMs = Date.now()) {
    if (!ms) return '';
    const d = new Date(ms);
    const day = (t) => { const x = new Date(t); return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
    const days = Math.round((day(nowMs) - day(ms)) / 86_400_000);
    const clock = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (days === 0) return `오늘 ${clock}`;
    if (days === 1) return `어제 ${clock}`;
    return `${d.getMonth() + 1}월 ${d.getDate()}일`;
  }

  const api = { endsWithBatchim, josa, num, remain, when };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Friendly = api;
})(typeof window !== 'undefined' ? window : globalThis);

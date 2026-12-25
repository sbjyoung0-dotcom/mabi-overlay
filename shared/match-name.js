(function (root) {
  'use strict';
  const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';

  const squash = (text) => String(text || '').toLowerCase().replace(/\s/g, '');

  function initialsOf(text) {
    return [...text].map((ch) => {
      const code = ch.charCodeAt(0) - 0xac00;
      return code >= 0 && code <= 11171 ? INITIALS[Math.floor(code / 588)] : ch;
    }).join('');
  }

  // 게임 거래소 검색처럼 띄어쓰기를 무시하고, 초성만 써도("ㅌㄴㅁ") 찾는다.
  function matchName(name, query) {
    const n = squash(name);
    const q = squash(query);
    if (!q) return false;
    return n.includes(q) || (/^[ㄱ-ㅎ]+$/.test(q) && initialsOf(n).includes(q));
  }

  const api = { matchName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MatchName = api;
})(typeof window !== 'undefined' ? window : globalThis);

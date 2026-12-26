/*
 * 득괘(得卦) 엔진 — 사람이 직접 뽑는 점
 * 난수: crypto.getRandomValues + 거부 표본추출(편향 없는 균등 정수)
 *
 * 1) 시초법(大衍筮法) — 『周易』「繫辭上傳」 제9장:
 *    "大衍之數五十，其用四十有九。分而爲二以象兩，掛一以象三，揲之以四以象四時，歸奇於扐以象閏…
 *     是故四營而成易，十有八變而成卦"
 *    절차는 朱熹 『周易本義』 「筮儀」를 따른다: 49개를 둘로 나누고(分二), 오른쪽에서 하나를 걸고(掛一),
 *    양쪽을 넷씩 세어(揲四) 나머지(1~4개)를 끼운다(歸奇). 이것이 한 번의 변(變). 남은 대를 다시 써서 세 번 변하면 한 효.
 *    세 변 뒤 남은 대 ÷ 4 = 6(노음)·7(소양)·8(소음)·9(노양). 이론 확률 1/16·5/16·7/16·3/16.
 * 2) 척전법(擲錢法, 以錢代蓍) — 동전 3개: 앞면 3·뒷면 2를 더해 6·7·8·9. 확률 1/8·3/8·3/8·1/8.
 * 효는 아래(초효)부터 위로 쌓는다. 6·9가 변효(동효).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DivinationEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const cryptoObj = root.crypto || (typeof require === 'function' ? require('crypto').webcrypto : null);

  // [0, n) 균등 정수 (거부 표본추출로 나머지 편향 제거)
  function randInt(n) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / n) * n;
    for (;;) {
      cryptoObj.getRandomValues(buf);
      if (buf[0] < limit) return buf[0] % n;
    }
  }

  // 한 번의 변(變): 대 total개 → 이번에 빠지는 대 수(掛一 + 歸奇 양쪽)
  function oneChange(total, log) {
    // 分而爲二: 왼쪽 묶음 크기를 1 ~ L 에서 고르게 뽑는다. L은 4의 배수라서 넷씩 센 나머지(1~4)가 고르게 나오고,
    // 오른쪽에는 掛一 뒤에도 1개 이상 남는다(L ≤ total−2). 이것이 전통 확률 1/16·5/16·7/16·3/16의 전제다.
    const L = 4 * Math.floor((total - 2) / 4);
    const left = 1 + randInt(L);
    let right = total - left;
    right -= 1;                                    // 掛一: 오른쪽 묶음에서 하나를 새끼손가락에 건다
    const remL = left % 4 || 4;                    // 揲之以四 → 歸奇: 나머지 1~4개
    const remR = right % 4 || 4;
    const removed = 1 + remL + remR;
    if (log) log.push({ total, left, right: right + 1, hang: 1, remL, remR, removed });
    return removed;
  }

  function yarrowLine(detail) {
    let stalks = 49;
    const steps = [];
    for (let k = 0; k < 3; k++) stalks -= oneChange(stalks, steps);
    const value = stalks / 4;                      // 36→9, 32→8, 28→7, 24→6
    if (detail) detail.push({ steps, remain: stalks, value });
    return value;
  }

  function coinLine(detail) {
    const coins = [0, 1, 2].map(() => randInt(2));   // 1 = 앞면(3), 0 = 뒷면(2)
    const value = coins.reduce((a, c) => a + (c ? 3 : 2), 0);
    if (detail) detail.push({ coins, value });
    return value;
  }

  // method: 'yarrow' | 'coin'
  function cast(method) {
    const lineFn = method === 'yarrow' ? yarrowLine : coinLine;
    const detail = [];
    const values = [];
    for (let i = 0; i < 6; i++) values.push(lineFn(detail));
    return {
      method,
      values,                                                  // 초효부터 6·7·8·9
      lines: values.map(v => (v === 7 || v === 9 ? 1 : 0)),   // 1 = 양효
      moving: values.map((v, i) => (v === 6 || v === 9 ? i : -1)).filter(i => i >= 0),
      detail
    };
  }

  const THEORY = { yarrow: { 6: 1 / 16, 7: 5 / 16, 8: 7 / 16, 9: 3 / 16 }, coin: { 6: 1 / 8, 7: 3 / 8, 8: 3 / 8, 9: 1 / 8 } };
  return { cast, yarrowLine, coinLine, randInt, THEORY };
});

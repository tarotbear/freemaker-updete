// 천문 계산 달력과 기존 표(한국천문연구원 기준 음양력 라이브러리, 절기 시각표)를 겹치는 기간에서 대조
const path = require('path');
const W = path.join(__dirname, '..', 'web');
const AC = require(path.join(W, 'js', 'astro-calendar.js'));
const KLC = require(path.join(W, 'vendor', 'korean-lunar-calendar.min.js'));
const fs = require('fs');
const load = (f, k) => { const h = {}; new Function('window', fs.readFileSync(path.join(W, 'vendor', f), 'utf8'))(h); return h[k]; };
const [y0, y1] = [+(process.argv[2] || 1912), +(process.argv[3] || 2050)];
let bad = [], n = 0;
for (let y = y0; y <= y1; y++) {
  for (const mo of AC.lunarYearMonths(y)) {
    for (const d of [1, mo.len]) {
      const c = new KLC();
      const ok = c.setLunarDate(y, mo.month, d, mo.leap);
      const s = ok && c.getSolarCalendar();
      const mine = AC.lunarToSolar(y, mo.month, d, mo.leap);
      n++;
      if (!ok || s.year !== mine.y || s.month !== mine.m || s.day !== mine.d) bad.push(`${y}-${mo.leap ? '윤' : ''}${mo.month}-${d}: 표 ${ok ? `${s.year}-${s.month}-${s.day}` : '없음'} / 계산 ${mine.y}-${mine.m}-${mine.d}`);
    }
    // 반대로 표에만 있는 윤달 확인
  }
  for (let m = 1; m <= 12; m++) {
    const has = new KLC().setLunarDate(y, m, 1, true);
    if (has !== AC.hasLeapMonth(y, m)) bad.push(`${y}년 ${m}월 윤달 여부: 표 ${has} / 계산 ${AC.hasLeapMonth(y, m)}`);
  }
}
console.log(`음력 ${y0}~${y1}: 비교 ${n}건, 불일치 ${bad.length}건`); bad.slice(0, 30).forEach(b => console.log('  ' + b));
// 절기 시각은 이제 표 없이 천문 계산만 쓰며, JPL Horizons 대조는 tools/verify-jpl.js 로 한다.

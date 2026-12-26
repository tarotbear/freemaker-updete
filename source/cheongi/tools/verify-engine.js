// 엔진 검증: lunar-javascript(독립 구현)의 팔자와 무작위 3000건 비교 + 알려진 사례 확인
// 실행: (lunar-javascript 설치된 폴더에서) node verify-engine.js
const path = require('path');
const E = require(path.join(__dirname, '..', 'web', 'js', 'saju-engine.js'));
const { Solar } = require('lunar-javascript');
const S = '甲乙丙丁戊己庚辛壬癸', B = '子丑寅卯辰巳午未申酉戌亥';
const gz = (p) => S[p.stem] + B[p.branch];
const p2 = (n) => String(n).padStart(2, '0');
let fail = 0, n = 0, rng = 12345;
const rand = () => (rng = (rng * 1103515245 + 12345) % 2147483648) / 2147483648;
for (let i = 0; i < 3000; i++) {
  const t = Date.UTC(1905, 0, 1) + rand() * (Date.UTC(2095, 0, 1) - Date.UTC(1905, 0, 1));
  const d = new Date(t);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, dd = d.getUTCDate(), h = d.getUTCHours(), mi = d.getUTCMinutes();
  for (const [sect, zi] of [[1, '23'], [2, '00']]) {
    for (const g of ['M', 'F']) {
      n++;
      const r = E.compute({ date: `${y}-${p2(m)}-${p2(dd)}`, time: `${p2(h)}:${p2(mi)}`, calType: 'solar', city: 'seoul', useSolarTime: false, ziMode: zi, gender: g, fixedOffsetMin: 480 });
      const ec = Solar.fromYmdHms(y, m, dd, h, mi, 0).getLunar().getEightChar(); ec.setSect(sect);
      const mine = [r.year, r.month, r.day, r.hour].map(gz).join(' ');
      const ref = [ec.getYear(), ec.getMonth(), ec.getDay(), ec.getTime()].join(' ');
      const yun = ec.getYun(g === 'M' ? 1 : 0);
      const refAge = yun.getStartYear() + (yun.getStartMonth() >= 6 ? 1 : 0);
      const ageOk = Math.abs(r.daeun.years * 12 + r.daeun.months - (yun.getStartYear() * 12 + yun.getStartMonth())) <= 1 && r.daeun.forward === yun.isForward();
      if (mine !== ref || !ageOk) { fail++; if (fail < 10) console.log('불일치', y, m, dd, h, mi, 'sect', sect, g, mine, '|', ref, r.daeun, yun.getStartYear(), yun.getStartMonth(), yun.isForward()); }
    }
  }
}
console.log(`팔자·대운 비교 ${n}건 중 불일치 ${fail}건`);
// 음양력 (한국천문연구원 기준 알려진 값)
const cases = [
  ['solar', '1995-05-18', false, '1995-04-19'],
  ['lunar', '2024-01-01', false, '2024-02-10'],
  ['lunar', '2023-02-01', true, '2023-03-22'],  // 2023 윤2월
  ['lunar', '2020-04-01', true, '2020-05-23']   // 2020 윤4월
];
for (const [ct, dt, leap, expect] of cases) {
  const [y, m, d] = dt.split('-').map(Number);
  const got = ct === 'lunar' ? E.lunarToSolar(y, m, d, leap) : E.solarToLunar(y, m, d);
  console.log(ct, dt, leap ? '(윤)' : '', '→', `${got.y}-${p2(got.m)}-${p2(got.d)}`, '기대', expect);
}
// 서머타임·표준시 이력
const r88 = E.compute({ date: '1988-07-01', time: '12:00', city: 'seoul', useSolarTime: false, gender: 'M' });
const r58 = E.compute({ date: '1958-01-10', time: '12:00', city: 'seoul', useSolarTime: false, gender: 'M' });
console.log('1988-07-01 서울 벽시계오프셋', r88.clock.wallOffsetMin, '서머타임', r88.clock.dstMin, '→ 보정시각', r88.clock.str);
console.log('1958-01-10 서울 표준오프셋', r58.clock.stdOffsetMin);
const ex = E.compute({ date: '1995-05-18', time: '08:30', city: 'seoul', useSolarTime: true, gender: 'M' });
console.log('1995-05-18 08:30 서울 진태양시', ex.clock.str, '보정', ex.clock.totalCorrectionMin, '분 (경도', ex.clock.lonCorrectionMin, '균시차', ex.clock.eotMin, ')', [ex.year, ex.month, ex.day, ex.hour].map(gz).join(' '), '대운', ex.daeun);

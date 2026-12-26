// 계산 검사: node tests/engine.test.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const S = require('../web/js/saju-engine.js');
const G = '甲乙丙丁戊己庚辛壬癸', J = '子丑寅卯辰巳午未申酉戌亥';
const gz = (p) => G[p.stem] + J[p.branch];
const calc = (date, time, extra) => {
  const r = S.compute({ date, time, calType: 'solar', city: 'seoul', gender: 'M', ziMode: '23', useSolarTime: false, ...extra });
  assert.ok(r.ok, `${date} ${time}`);
  return r;
};

// 기준 명식
assert.equal(gz(calc('2000-01-01', '12:00').day), '戊午');
assert.equal(['year', 'month', 'day', 'hour'].map(k => gz(calc('1995-05-18', '08:30', { useSolarTime: true })[k])).join(' '), '乙亥 辛巳 己酉 戊辰');

// 표준시 변경과 서머타임: [날짜, 표준시, 서머타임]
for (const [date, std, dst] of [
  ['1912-01-05', 540, 0], ['1953-12-31', 540, 0], ['1954-01-02', 540, 0], ['1954-03-20', 540, 0], ['1954-03-22', 510, 0],
  ['1955-07-01', 510, 60], ['1960-06-01', 510, 60], ['1961-08-09', 510, 0], ['1961-08-11', 540, 0], ['1961-12-31', 540, 0],
  ['1962-01-02', 540, 0], ['1987-07-01', 540, 60], ['1988-07-01', 540, 60], ['1988-12-01', 540, 0], ['2024-07-01', 540, 0],
]) {
  const { clock } = calc(date, '09:10');
  assert.deepEqual([clock.stdOffsetMin, clock.dstMin], [std, dst], date);
}
assert.equal(calc('1961-09-15', '09:10').hour.branch, 5); // 巳시. 예전에는 08:40 辰시
assert.equal(calc('1988-07-01', '09:10').hour.branch, 4); // 서머타임을 빼면 08:10 辰시

// 대운 시작: 개월은 0~11, 합계는 날수와 맞음. 음력 왕복 일치
let n = 0;
for (let t = Date.UTC(1905, 0, 1); t < Date.UTC(2100, 0, 1); t += 86400000 * 11.37, n++) {
  const iso = new Date(t).toISOString();
  const r = calc(iso.slice(0, 10), iso.slice(11, 16), { useSolarTime: true, gender: n % 2 ? 'M' : 'F' });
  const { years, months, days } = r.daeun;
  assert.ok(months >= 0 && months < 12 && Math.abs(years * 12 + months - days * 4) <= 0.5001, iso);
  assert.deepEqual(S.lunarToSolar(r.lunar.y, r.lunar.m, r.lunar.d, r.lunar.leap), r.solar, iso);
}

// '지금' 점술: 질문 장소가 달라도 같은 순간이어야 함
const Systems = require('../web/js/systems.js');
const natal = calc('1995-05-18', '08:30');
for (const queryCity of ['seoul', 'beijing', 'tokyo']) {
  const r = Systems.computeAll(natal, { divTime: 'now', queryCity, birthCity: 'seoul', useSolarTime: true, ziMode: '23', gender: 'M', targetDate: '2026-12-24', qmMethod: 'zhirun' });
  assert.ok(Math.abs(r.moment.utcMs - Date.now()) < 120000, queryCity);
}
console.log(`PASS 기준 명식, 표준시·서머타임 15건, 대운·음력 ${n}건, 질문 장소 3곳`);

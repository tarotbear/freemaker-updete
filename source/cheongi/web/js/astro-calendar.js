/*
 * 천문 계산 달력 (표 범위 밖 연도용)
 * - 근거: 태양 겉보기 황경이 15°의 배수가 되는 순간 = 24절기 (현행 정기법, 시헌력 이후)
 *         달과 태양의 황경차 0° 순간 = 합삭, 합삭이 든 날 = 초하루 (정삭법)
 *         동지가 든 달 = 11월, 동지~다음 동지 사이 달이 13개면 첫 번째 '중기 없는 달'이 윤달 (무중치윤법)
 *         날짜 경계는 한국 표준시(동경 135°, UTC+9, 「표준시에 관한 법률」)
 * - 천체 위치: astronomy-engine (Don Cross, MIT, VSOP87·ELP 기반, ΔT는 Espenak–Meeus 다항식)
 * - 검증: 겹치는 기간(1912~2050년)에서 한국천문연구원 기준 음양력 표와 대조 (tools/verify-astro-calendar.js)
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AstroCalendar = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const DAY = 86400000;
  const KST = 9 * 3600000;
  let A = root.Astronomy || null;
  function astro() {
    if (A) return A;
    if (typeof require === 'function') { try { A = require('../vendor/astronomy.browser.min.js'); } catch (e) { /* ignore */ } }
    if (!A) throw new Error('천문 계산 라이브러리(astronomy-engine)를 불러오지 못했습니다.');
    return A;
  }

  // ---------- 24절기 ----------
  // 절기 번호 k(0=소한, 1=대한, …, 23=동지)의 태양 황경 = 285° + 15°k
  const termCache = {};
  function termUtcMs(year, k) {
    const key = year * 24 + k;
    if (termCache[key] != null) return termCache[key];
    const lon = (285 + 15 * k) % 360;
    const approx = Date.UTC(year, 0, 6) + k * 15.2184 * DAY;       // 평균 간격으로 근사한 뒤
    const t = astro().SearchSunLongitude(lon, new Date(approx - 12 * DAY), 24); // 정확한 순간을 탐색
    if (!t) throw new Error(`절기 계산 실패: ${year}년 ${k}`);
    return (termCache[key] = t.date.getTime());
  }
  const jieUtcMs = (year, i) => termUtcMs(year, i * 2);        // 12절 (소한·입춘…대설)
  const junggiUtcMs = (year, i) => termUtcMs(year, i * 2 + 1);  // 12중기 (대한·우수…동지)

  // ---------- 합삭과 음력 ----------
  const kstDay = (utcMs, off) => Math.floor((utcMs + (off == null ? KST : off)) / DAY); // 1970-01-01 기준 일수
  function newMoonOnOrBefore(utcMs) {
    const t = astro().SearchMoonPhase(0, new Date(utcMs - 32 * DAY), 33);
    let cur = t.date.getTime();
    for (;;) {
      const n = astro().SearchMoonPhase(0, new Date(cur + DAY), 31).date.getTime();
      if (n > utcMs) return cur;
      cur = n;
    }
  }
  const nextNewMoon = (utcMs) => astro().SearchMoonPhase(0, new Date(utcMs + DAY), 31).date.getTime();

  // 세(歲) n: n년 동지가 든 달(11월)부터 n+1년 동지가 든 달 직전까지의 달 목록
  const suiCache = {};
  function sui(n, off) {
    const key = n + ':' + (off == null ? KST : off);
    if (suiCache[key]) return suiCache[key];
    const ws0 = termUtcMs(n, 23), ws1 = termUtcMs(n + 1, 23);
    // 동지가 든 날(현지 날짜)을 포함하는 달의 합삭: 동지 날짜의 끝 이전 마지막 합삭
    const dayEnd = (ms) => (kstDay(ms, off) + 1) * DAY - (off == null ? KST : off) - 1;
    let m = newMoonOnOrBefore(dayEnd(ws0));
    const stop = kstDay(newMoonOnOrBefore(dayEnd(ws1)), off);
    const starts = [];
    while (kstDay(m, off) < stop) { starts.push(m); m = nextNewMoon(m); }
    const days = starts.map(s => kstDay(s, off)).concat([stop]);
    // 각 달에 든 중기
    const zq = [];
    for (let y = n; y <= n + 1; y++) for (let i = 0; i < 12; i++) zq.push(kstDay(junggiUtcMs(y, i), off));
    const months = [];
    let leapUsed = starts.length !== 13; // 13개월일 때만 윤달을 둔다
    let num = 11, yr = n;
    for (let i = 0; i < starts.length; i++) {
      const s = days[i], e = days[i + 1];
      const hasZq = zq.some(z => z >= s && z < e);
      let leap = false;
      if (!leapUsed && i > 0 && !hasZq) { leap = true; leapUsed = true; }
      if (!leap && i > 0) { num = num % 12 + 1; if (num === 1) yr = n + 1; }
      months.push({ startDay: s, len: e - s, month: num, leap, year: yr });
    }
    return (suiCache[key] = months);
  }
  // 음력 y년의 달 목록(1월~12월, 윤달 포함)
  function lunarYearMonths(y, off) {
    return sui(y - 1, off).concat(sui(y, off)).filter(m => m.year === y);
  }
  const dayToYmd = (dn) => { const d = new Date(dn * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
  const ymdToDay = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / DAY);

  function lunarToSolar(y, m, d, leap, off) {
    const mo = lunarYearMonths(y, off).find(x => x.month === m && x.leap === !!leap);
    if (!mo || d < 1 || d > mo.len) return null;
    return dayToYmd(mo.startDay + d - 1);
  }
  function solarToLunar(y, m, d, off) {
    const dn = ymdToDay(y, m, d);
    for (const yy of [y - 1, y]) {
      for (const mo of sui(yy, off)) {
        if (dn >= mo.startDay && dn < mo.startDay + mo.len) return { y: mo.year, m: mo.month, d: dn - mo.startDay + 1, leap: mo.leap };
      }
    }
    return null;
  }
  function hasLeapMonth(y, m, off) { return lunarYearMonths(y, off).some(x => x.month === m && x.leap); }

  // ---------- 진태양시 ----------
  // 균시차(분) = 시태양시 − 평균태양시. 태양 시간각을 직접 계산한다.
  function equationOfTimeMin(utcMs) {
    const Ax = astro();
    const lon = 0;
    const ha = Ax.HourAngle(Ax.Body.Sun, new Date(utcMs), new Ax.Observer(0, lon, 0)); // 시간 단위
    const apparent = (ha + 12) % 24;                         // 그리니치 시태양시
    const mean = ((utcMs / 3600000) % 24 + 24) % 24;          // 그리니치 평균태양시
    let e = (apparent - mean) * 60;
    if (e > 720) e -= 1440; if (e < -720) e += 1440;
    return e;
  }

  return { termUtcMs, jieUtcMs, junggiUtcMs, lunarToSolar, solarToLunar, hasLeapMonth, lunarYearMonths, equationOfTimeMin };
});

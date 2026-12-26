/*
 * 천기희경 사주 엔진 v4
 * - 절입 시각: js/astro-calendar.js 천문 계산 (astronomy-engine, ΔT = Espenak–Meeus/NASA)
 * - 음양력 변환: korean-lunar-calendar (한국천문연구원 기준, 1000~2050), 그 뒤는 천문 계산
 *   (1912~2050년 한국천문연구원 음양력과 전수 일치 확인: tools/verify-astro-calendar.js)
 * - 표준시/서머타임 이력: 기기 내장 시간대 DB(Intl, Asia/Seoul 등)
 * - 진태양시: 경도 보정 + 균시차(Equation of Time)
 * 브라우저(window.SajuEngine)와 Node(module.exports) 양쪽에서 동작.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SajuEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const MIN = 60000;
  const DAY = 86400000;
  const JIE_NAMES = ['소한(小寒)', '입춘(立春)', '경칩(驚蟄)', '청명(清明)', '입하(立夏)', '망종(芒種)',
    '소서(小暑)', '입추(立秋)', '백로(白露)', '한로(寒露)', '입동(立冬)', '대설(大雪)'];

  // 도시: 경도와 시간대(IANA). 시간대는 과거 표준시 변경(1954~61 UTC+8:30)·서머타임까지 반영.
  const CITIES = {
    seoul:     { name: '서울',      lon: 126.98, lat: 37.57, tz: 'Asia/Seoul' },
    mokpo:     { name: '목포·전남', lon: 126.39, lat: 34.81, tz: 'Asia/Seoul' },
    incheon:   { name: '인천·경기', lon: 126.70, lat: 37.46, tz: 'Asia/Seoul' },
    gwangju:   { name: '광주·호남', lon: 126.85, lat: 35.16, tz: 'Asia/Seoul' },
    daejeon:   { name: '대전·충청', lon: 127.38, lat: 36.35, tz: 'Asia/Seoul' },
    jeonju:    { name: '전주·전북', lon: 127.15, lat: 35.82, tz: 'Asia/Seoul' },
    daegu:     { name: '대구·경북', lon: 128.60, lat: 35.87, tz: 'Asia/Seoul' },
    gangneung: { name: '강릉·강원', lon: 128.89, lat: 37.75, tz: 'Asia/Seoul' },
    busan:     { name: '부산·경남', lon: 129.07, lat: 35.18, tz: 'Asia/Seoul' },
    ulsan:     { name: '울산',      lon: 129.31, lat: 35.54, tz: 'Asia/Seoul' },
    jeju:      { name: '제주',      lon: 126.53, lat: 33.50, tz: 'Asia/Seoul' },
    standard:  { name: '동경135°',  lon: 135.00, lat: 35.00, tz: 'Asia/Seoul' },
    tokyo:     { name: '도쿄',      lon: 139.69, lat: 35.69, tz: 'Asia/Tokyo' },
    beijing:   { name: '베이징',    lon: 116.40, lat: 39.90, tz: 'Asia/Shanghai' }
  };

  // ---------- 절입 시각: 천문 계산(js/astro-calendar.js) 단일 출처 ----------
  // JPL Horizons 대조(tools/verify-jpl.js): 1905~2050년 ±30초, 역학시 기준 ±15초. 2050년 이후 차이는 미래 ΔT 추정 차이.
  let acCache;
  function astroCal() {
    if (acCache) return acCache;
    acCache = root.AstroCalendar || (typeof require === 'function' ? require('./astro-calendar.js') : null);
    if (!acCache) throw new Error('천문 계산 달력(AstroCalendar)을 불러오지 못했습니다.');
    return acCache;
  }
  const jieAt = (year, idx) => astroCal().jieUtcMs(year, idx);
  // 절입 경계 경고 폭(분): 현재와 멀수록 ΔT 불확실성이 커진다
  // (JPL과의 차이: 2100년 약 2.3분, 2180년 약 5.5분. 2000~2050년은 3분, 그 밖은 25년을 넘는 만큼 제곱으로 넓힘: 2100년 6분, 2180년 약 23분)
  function boundaryWarnMin(year) { return 3 + Math.pow(Math.max(0, Math.abs(year - 2025) - 25) / 50, 2) * 2 * 1.5; }
  // 출생 정밀 계산 지원 범위
  const BIRTH_Y0 = 1900, BIRTH_Y1 = 2200;
  function inSupportedRange(year) { return year >= BIRTH_Y0 && year <= BIRTH_Y1; }
  // utc 시각 직전/직후 절입 찾기
  function findJie(utcMs) {
    const y = new Date(utcMs).getUTCFullYear();
    const list = [];
    for (let yy = y - 1; yy <= y + 1; yy++) {
      for (let i = 0; i < 12; i++) {
        const ms = jieAt(yy, i);
        if (ms != null) list.push({ year: yy, idx: i, ms });
      }
    }
    let prev = null, next = null;
    for (const j of list) {
      if (j.ms <= utcMs) prev = j;
      else if (!next) next = j;
    }
    return { prev, next };
  }

  // ---------- 24절기 (절 + 중기) ----------
  const TERM24_NAMES = ['소한', '대한', '입춘', '우수', '경칩', '춘분', '청명', '곡우', '입하', '소만', '망종', '하지',
    '소서', '대서', '입추', '처서', '백로', '추분', '한로', '상강', '입동', '소설', '대설', '동지'];
  // utc 직전의 24절기: { idx(0=소한…23=동지), year, ms, name }
  function findTerm24(utcMs) {
    const y = new Date(utcMs).getUTCFullYear();
    let best = null;
    for (let yy = y - 1; yy <= y; yy++) {
      for (let i = 0; i < 12; i++) {
        const a = jieAt(yy, i);
        const b = astroCal().junggiUtcMs(yy, i);
        if (a != null && a <= utcMs && (!best || a > best.ms)) best = { idx: i * 2, year: yy, ms: a };
        if (b != null && b <= utcMs && (!best || b > best.ms)) best = { idx: i * 2 + 1, year: yy, ms: b };
      }
    }
    if (best) best.name = TERM24_NAMES[best.idx];
    return best;
  }

  // ---------- 시간대 ----------
  const dtfCache = {};
  function tzOffsetMin(utcMs, tz) {
    if (!tz) return 540;
    try {
      if (!dtfCache[tz]) {
        dtfCache[tz] = new Intl.DateTimeFormat('en-US', {
          timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
          hour: 'numeric', minute: 'numeric', second: 'numeric'
        });
      }
      const p = {};
      dtfCache[tz].formatToParts(new Date(utcMs)).forEach(x => { p[x.type] = x.value; });
      const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
      return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / MIN);
    } catch (e) {
      return tz === 'Asia/Shanghai' ? 480 : 540;
    }
  }
  // 현지 벽시계 시각 → UTC
  function localToUtc(y, m, d, h, mi, tz) {
    const wall = Date.UTC(y, m - 1, d, h, mi);
    let guess = wall - 540 * MIN;
    for (let i = 0; i < 3; i++) guess = wall - tzOffsetMin(guess, tz) * MIN;
    return guess;
  }
  // 그 순간의 표준시 오프셋(서머타임 제외).
  // 서머타임은 앞뒤 200일 안에 모두 더 낮은 오프셋이 있다. 한쪽만 다르면 표준시 자체가 바뀐 것이다
  // (1954-03-21 UTC+9→+8:30, 1961-08-10 UTC+8:30→+9는 서머타임이 아님).
  function standardOffsetMin(utcMs, tz) {
    const lowest = (dir) => {
      let min = Infinity;
      for (let d = 20; d <= 200; d += 20) min = Math.min(min, tzOffsetMin(utcMs + dir * d * DAY, tz));
      return min;
    };
    return Math.min(tzOffsetMin(utcMs, tz), Math.max(lowest(-1), lowest(1)));
  }

  // 균시차(분): 천문 계산(태양 시간각)이 가능하면 그 값, 아니면 NOAA 근사식(오차 약 ±0.5분)
  function equationOfTimeMin(utcMs) {
    try { return astroCal().equationOfTimeMin(utcMs); } catch (e) { /* 근사식 사용 */ }
    const d = new Date(utcMs);
    const start = Date.UTC(d.getUTCFullYear(), 0, 1);
    const doy = Math.floor((utcMs - start) / DAY) + 1;
    const hour = d.getUTCHours() + d.getUTCMinutes() / 60;
    const g = 2 * Math.PI / 365 * (doy - 1 + (hour - 12) / 24);
    return 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
      - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  }

  // ---------- 달력 ----------
  function jdn(y, m, d) {
    const a = Math.floor((14 - m) / 12);
    const y2 = y + 4800 - a;
    const m2 = m + 12 * a - 3;
    return d + Math.floor((153 * m2 + 2) / 5) + 365 * y2 + Math.floor(y2 / 4) - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
  }
  function getLunarLib() {
    if (root.KoreanLunarCalendar) return root.KoreanLunarCalendar;
    if (typeof require === 'function') {
      try { return require('../vendor/korean-lunar-calendar.min.js'); } catch (e) { /* ignore */ }
    }
    return null;
  }
  // 한국천문연구원 음양력 자료는 2050년 12월 31일(음력 2050년 11월 18일)까지 → 그 뒤는 천문 계산
  const LUNAR_TABLE_LAST_Y = 2050;
  function lunarToSolar(y, m, d, leap) {
    const L = getLunarLib();
    if (L && y <= LUNAR_TABLE_LAST_Y) {
      const c = new L();
      if (c.setLunarDate(y, m, d, !!leap)) { const s = c.getSolarCalendar(); return { y: s.year, m: s.month, d: s.day }; }
      if (y < LUNAR_TABLE_LAST_Y) return null;
    }
    const AC = astroCal();
    return AC && y >= LUNAR_TABLE_LAST_Y ? AC.lunarToSolar(y, m, d, leap) : null;
  }
  function solarToLunar(y, m, d) {
    const L = getLunarLib();
    if (L) {
      const c = new L();
      if (c.setSolarDate(y, m, d)) { const l = c.getLunarCalendar(); return { y: l.year, m: l.month, d: l.day, leap: !!l.intercalation }; }
    }
    const AC = astroCal();
    return AC && y > LUNAR_TABLE_LAST_Y ? AC.solarToLunar(y, m, d) : null;
  }
  // 해당 음력 연·월에 윤달이 있는지
  function hasLeapMonth(y, m) {
    if (y >= LUNAR_TABLE_LAST_Y) { const AC = astroCal(); if (AC) return AC.hasLeapMonth(y, m); }
    const L = getLunarLib();
    return L ? new L().setLunarDate(y, m, 1, true) : false;
  }

  const mod = (n, k) => ((n % k) + k) % k;
  const pillarOf60 = (i) => ({ stem: i % 10, branch: i % 12, idx: i });

  function dayPillar(y, m, d) { return pillarOf60(mod(jdn(y, m, d) + 49, 60)); }

  function yearMonthPillars(utcMs) {
    const { prev, next } = findJie(utcMs);
    const sajuYear = prev.idx === 0 ? prev.year - 1 : prev.year;
    const yearIdx = mod(sajuYear - 4, 60);
    const yearStem = yearIdx % 10;
    const monthBranch = (prev.idx + 1) % 12; // 소한→丑, 입춘→寅 … 대설→子
    const monthStem = ([2, 4, 6, 8, 0][yearStem % 5] + mod(monthBranch - 2, 12)) % 10;
    return {
      year: pillarOf60(yearIdx),
      month: { stem: monthStem, branch: monthBranch },
      sajuYear, prev, next
    };
  }

  /**
   * 출생 정보로 사주 원국 산출.
   * opts: { date:'YYYY-MM-DD', time:'HH:MM', calType:'solar'|'lunar', leap:boolean,
   *         city:key, useSolarTime:boolean, ziMode:'23'|'00', gender:'M'|'F',
   *         hourOverride?:0..11, fixedOffsetMin?:number(테스트용) }
   */
  function compute(opts) {
    const city = CITIES[opts.city] || CITIES.seoul;
    const [iy, im, id] = String(opts.date || '').split('-').map(Number);
    const [ih, imi] = String(opts.time || '12:00').split(':').map(Number);
    const errors = [];
    if (!iy || !im || !id) errors.push('생년월일을 확인해 주세요.');
    const hh = Number.isFinite(ih) ? ih : 12;
    const mi = Number.isFinite(imi) ? imi : 0;

    // 1) 양력 날짜 확정
    let solar = { y: iy, m: im, d: id };
    let lunar = null;
    if (opts.calType === 'lunar') {
      const s = lunarToSolar(iy, im, id, opts.leap);
      if (!s) {
        errors.push(opts.leap ? `음력 ${iy}년 ${im}월에는 윤달이 없거나 날짜 범위를 벗어났습니다.` : '음력 날짜가 올바르지 않습니다.');
      } else {
        solar = s;
        lunar = { y: iy, m: im, d: id, leap: !!opts.leap };
      }
    }
    if (!lunar) lunar = solarToLunar(solar.y, solar.m, solar.d);
    if (!inSupportedRange(solar.y)) errors.push(`${BIRTH_Y0}~${BIRTH_Y1}년 출생만 정밀 계산을 지원합니다.`);
    if (errors.length) return { ok: false, errors };

    // 2) 출생 순간(UTC)
    const hasFixed = Number.isFinite(opts.fixedOffsetMin);
    const utc = hasFixed
      ? Date.UTC(solar.y, solar.m - 1, solar.d, hh, mi) - opts.fixedOffsetMin * MIN
      : localToUtc(solar.y, solar.m, solar.d, hh, mi, city.tz);
    const wallOffset = hasFixed ? opts.fixedOffsetMin : tzOffsetMin(utc, city.tz);
    const stdOffset = hasFixed ? opts.fixedOffsetMin : standardOffsetMin(utc, city.tz);
    const dstMin = wallOffset - stdOffset;

    // 3) 일주·시주용 시계: 진태양시 또는 표준시(서머타임 제거)
    const eot = equationOfTimeMin(utc);
    const lonMin = city.lon * 4;
    const clockOffset = opts.useSolarTime ? lonMin + eot : stdOffset;
    const clock = new Date(utc + clockOffset * MIN);
    const cy = clock.getUTCFullYear(), cm = clock.getUTCMonth() + 1, cd = clock.getUTCDate();
    const cH = clock.getUTCHours(), cMi = clock.getUTCMinutes();
    const clockMinOfDay = cH * 60 + cMi;
    let hourBranch = Math.floor(mod(clockMinOfDay + 60, 1440) / 120);
    const isLateZi = cH >= 23; // 23:00~23:59
    if (Number.isInteger(opts.hourOverride)) hourBranch = opts.hourOverride;

    // 일주: 전통(23시 일주 변경) vs 야자시(자정 변경)
    const ziMode = opts.ziMode === '00' ? '00' : '23';
    let dY = cy, dM = cm, dD = cd;
    if (isLateZi && ziMode === '23' && !Number.isInteger(opts.hourOverride)) {
      const nx = new Date(Date.UTC(cy, cm - 1, cd) + DAY);
      dY = nx.getUTCFullYear(); dM = nx.getUTCMonth() + 1; dD = nx.getUTCDate();
    }
    const day = dayPillar(dY, dM, dD);
    // 시간 천간: 야자시(23시대, 자정 기준 모드)는 다음날 일간으로 자시 천간을 정함
    const stemBaseDay = (isLateZi && ziMode === '00' && hourBranch === 0) ? (day.stem + 1) % 10 : day.stem;
    const hourStem = ([0, 2, 4, 6, 8][stemBaseDay % 5] + hourBranch) % 10;

    // 4) 연주·월주: 절입 '순간'과 비교 (시각 단위)
    const ym = yearMonthPillars(utc);

    // 5) 대운수: 순행=다음 절입까지, 역행=직전 절입부터 (3일=1년, 1일=4개월)
    const yangYear = ym.year.stem % 2 === 0;
    const forward = (yangYear && opts.gender !== 'F') || (!yangYear && opts.gender === 'F');
    const diffDays = (forward ? (ym.next.ms - utc) : (utc - ym.prev.ms)) / DAY;
    const totalMonths = Math.round(diffDays * 4); // 먼저 반올림해야 '3년 12개월'이 나오지 않는다
    const dYears = Math.floor(totalMonths / 12);
    const dMonths = totalMonths % 12;
    const startAge = Math.min(10, Math.max(1, Math.round(diffDays / 3)));

    // 태원(胎元): 『三命通會』 論胎元 「以當生前三百日爲十月之氣 乃是受胎之正」 — 출생 300일 전(같은 일진)의 절기 월주
    const tUtc = utc - 300 * DAY, tYm = yearMonthPillars(tUtc);
    const taiwon = { stem: tYm.month.stem, branch: tYm.month.branch, utcMs: tUtc };

    // 공망
    const xun = mod(day.branch - day.stem, 12);

    const fmtKst = (ms) => {
      const k = new Date(ms + 540 * MIN);
      const p = (n) => String(n).padStart(2, '0');
      return `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())}`;
    };
    const p2 = (n) => String(n).padStart(2, '0');

    return {
      ok: true,
      year: { stem: ym.year.stem, branch: ym.year.branch },
      month: ym.month,
      day: { stem: day.stem, branch: day.branch },
      hour: { stem: hourStem, branch: hourBranch },
      jdn: jdn(dY, dM, dD),
      baziYear: ym.sajuYear,
      jeolgiName: JIE_NAMES[ym.prev.idx],
      jeolgiAtKst: fmtKst(ym.prev.ms),
      nextJeolgiName: JIE_NAMES[ym.next.idx],
      nextJeolgiAtKst: fmtKst(ym.next.ms),
      gongmang: [(xun + 10) % 12, (xun + 11) % 12],
      daysSinceJie: (utc - ym.prev.ms) / DAY,
      daeun: { forward, days: diffDays, startAge, years: dYears, months: dMonths },
      taiwon: Object.assign(taiwon, { atKst: fmtKst(tUtc) }),
      daysToNextJeolgi: Math.round((ym.next.ms - utc) / DAY),
      daysToPrevJeolgi: Math.round((utc - ym.prev.ms) / DAY),
      solar, lunar,
      input: { h: hh, mi },
      clock: {
        h: cH, mi: cMi, str: `${p2(cH)}:${p2(cMi)}`,
        dateShift: Math.round((Date.UTC(cy, cm - 1, cd) - Date.UTC(solar.y, solar.m - 1, solar.d)) / DAY),
        totalCorrectionMin: Math.round(clockOffset - wallOffset),
        lonCorrectionMin: Math.round(lonMin - stdOffset),
        eotMin: Math.round(eot * 10) / 10,
        dstMin, stdOffsetMin: stdOffset, wallOffsetMin: wallOffset
      },
      isLateZi, ziMode, city,
      utcMs: utc,
      term24: findTerm24(utc),
      jeolgiNearMin: Math.min(Math.abs(utc - ym.prev.ms), Math.abs(ym.next.ms - utc)) / MIN < boundaryWarnMin(solar.y)
        ? Math.round(Math.min(Math.abs(utc - ym.prev.ms), Math.abs(ym.next.ms - utc)) / MIN * 10) / 10 : null
    };
  }

  // 특정 날짜(정오, 한국 표준시)의 간지 — 일운·월운·세운 계산용
  function pillarsForDate(y, m, d, hourBranch) {
    const utc = localToUtc(y, m, d, 12, 0, 'Asia/Seoul');
    const ym = yearMonthPillars(utc);
    const day = dayPillar(y, m, d);
    const hb = Number.isInteger(hourBranch) ? hourBranch : 6;
    const xun = mod(day.branch - day.stem, 12);
    return {
      year: { stem: ym.year.stem, branch: ym.year.branch },
      month: ym.month,
      day: { stem: day.stem, branch: day.branch },
      hour: { stem: ([0, 2, 4, 6, 8][day.stem % 5] + hb) % 10, branch: hb },
      jdn: jdn(y, m, d),
      baziYear: ym.sajuYear,
      jeolgiName: JIE_NAMES[ym.prev.idx],
      gongmang: [(xun + 10) % 12, (xun + 11) % 12],
      daysToNextJeolgi: Math.round((ym.next.ms - utc) / DAY),
      daysToPrevJeolgi: Math.round((utc - ym.prev.ms) / DAY),
      daysSinceJie: (utc - ym.prev.ms) / DAY
    };
  }

  // 특정 연·월(양력)의 월주: 그 달 15일 기준
  function monthPillarOf(y, m) { return pillarsForDate(y, m, 15).month; }

  return {
    CITIES, JIE_NAMES, TERM24_NAMES, findTerm24, compute, pillarsForDate, monthPillarOf,
    lunarToSolar, solarToLunar, hasLeapMonth, jdn, dayPillar,
    _internal: { tzOffsetMin, localToUtc, equationOfTimeMin, findJie, jieAt, standardOffsetMin }
  };
});

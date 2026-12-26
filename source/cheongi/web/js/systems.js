/*
 * 천기희경 체계별 계산 모듈 (계산만, 화면 출력은 render-systems.js)
 * 입력: SajuEngine.compute() 결과(원국) + 옵션
 * 각 체계는 실제 전통 산식으로 계산한다. 검증 가능한 산식이 없는 체계(태을신수·하락이수)는 결과를 만들지 않는다.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Systems = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const SE = root.SajuEngine || (typeof require === 'function' ? require('./saju-engine.js') : null);
  const mod = (n, k) => ((n % k) + k) % k;

  const SH = '甲乙丙丁戊己庚辛壬癸'.split('');
  const SK = '갑을병정무기경신임계'.split('');
  const BH = '子丑寅卯辰巳午未申酉戌亥'.split('');
  const BK = '자축인묘진사오미신유술해'.split('');
  const EL = ['목', '화', '토', '금', '수'];
  const ELH = ['木', '火', '土', '金', '水'];
  const stemEl = (s) => Math.floor(s / 2);
  const BR_EL = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
  const brEl = (b) => BR_EL[b];
  const gz = (s, b) => SH[s] + BH[b];
  const gzK = (s, b) => SK[s] + BK[b];
  const idx60 = (s, b) => mod(6 * s - 5 * b, 60);
  // 오행 관계: a 기준으로 b 가 0 같음, 1 내가 생, 2 내가 극, 3 나를 극, 4 나를 생
  const rel = (a, b) => mod(b - a, 5);
  const ROLE = ['비겁', '식상', '재성', '관성', '인성'];
  const DIR8 = { 1: '북', 2: '남서', 3: '동', 4: '남동', 5: '중앙', 6: '북서', 7: '서', 8: '북동', 9: '남' };

  // ================= 사주 분석 (강약·용신·점수) =================
  // 인원사령(人元司事): 『三命通會』 권2 「論人元司事」 — 절입 뒤 며칠째에 어느 천간이 월령을 맡는가(30일 기준)
  //   寅: 艮土5·丙5·甲20, 卯: 甲7·乙23, 辰: 乙7·壬5·戊18, 巳: 戊7·庚5·丙18, 午: 丙7·丁23, 未: 丁7·甲5·己18,
  //   申: 坤土5·壬5·庚20, 酉: 庚7·辛23, 戌: 辛7·丙5·戊18, 亥: 戊5·甲5·壬20, 子: 壬7·癸23, 丑: 癸7·庚5·己18
  //   (艮土는 戊, 坤土는 己로 둔다. 강약 판정은 오행만 쓰므로 음양은 결과에 영향이 없다.)
  // 『滴天髓』 「月令論」: "月令提綱…人元用事之神，宅之向也" — 월령은 사령 천간으로 본다.
  const SASA = [
    [[8, 7], [9, 23]], [[9, 7], [6, 5], [5, 18]], [[4, 5], [2, 5], [0, 20]], [[0, 7], [1, 23]],
    [[1, 7], [8, 5], [4, 18]], [[4, 7], [6, 5], [2, 18]], [[2, 7], [3, 23]], [[3, 7], [0, 5], [5, 18]],
    [[5, 5], [8, 5], [6, 20]], [[6, 7], [7, 23]], [[7, 7], [2, 5], [4, 18]], [[4, 5], [0, 5], [8, 20]]
  ];
  // 지장간(藏干): 『淵海子平』 「地支藏遁歌」 — 子癸, 丑癸辛己, 寅甲丙戊, 卯乙, 辰乙戊癸, 巳庚丙戊,
  //   午丁己, 未乙己丁, 申庚壬戊, 酉辛, 戌辛丁戊, 亥壬甲
  const ZANG = [[9], [9, 7, 5], [0, 2, 4], [1], [1, 4, 9], [6, 2, 4], [3, 5], [1, 5, 3], [6, 8, 4], [7], [7, 3, 4], [8, 0]];
  // 지지 b 의 오행 구성 비율 [목,화,토,금,수] = 사령 일수 / 30
  const brMix = (b) => { const v = [0, 0, 0, 0, 0]; SASA[b].forEach(([s, d]) => { v[stemEl(s)] += d / 30; }); return v; };
  // 절입 후 d일째 사령 천간
  const sasaStem = (b, d) => { let acc = 0; for (const [s, n] of SASA[b]) { acc += n; if (d < acc) return s; } return SASA[b][SASA[b].length - 1][0]; };

  /*
   * 강약(旺衰): 『淵海子平』 「論日為主」 "看日加臨於甚度，或身旺或身弱 … 金木水火土之數 … 後看月令中金木水火土何者旺"
   *   ① 득령: 사령 천간이 일간과 같은 오행(비겁)이거나 일간을 생함(인성)
   *   ② 득지: 지지의 지장간에 일간과 같은 오행이 있음(통근)
   *   ③ 득세: 드러난 글자(일간 제외 천간 + 지지 본기) 중 비겁·인성 수 ≥ 식상·재성·관성 수
   * 고전은 수치 경계를 두지 않으므로, "月令提綱"(『滴天髓』)에 따라 월령을 으뜸으로 하여
   *   득령 + (득지 또는 득세) → 신강 / 실령 + (득지·득세 중 하나 이하) → 신약 / 그 밖 → 중화로 표시한다.
   * 억부: 『滴天髓』 「衰旺論」 "旺則宜洩宜傷，衰則喜幫喜助"
   *   『淵海子平』 「論五行生剋制化」 "強金得水方挫其鋒 / 金旺得火方成器皿 / 金賴土生，土多金埋 / 衰遇剋必…"
   */
  function analyzeSaju(bazi, opts) {
    const timeKnown = !(opts && opts.timeUnknown);
    const ds = bazi.day.stem;
    const me = stemEl(ds);
    const eOf = (r) => mod(me + r, 5);
    const pillars = timeKnown ? ['year', 'month', 'day', 'hour'] : ['year', 'month', 'day'];
    const counts = [0, 0, 0, 0, 0];                              // 드러난 글자 오행 수(지지는 본기 오행)
    pillars.forEach(k => { counts[stemEl(bazi[k].stem)]++; counts[brEl(bazi[k].branch)]++; });
    const roleCnt = [0, 0, 0, 0, 0];                             // 일간 제외 십신별 글자 수
    pillars.forEach(k => { if (k !== 'day') roleCnt[rel(me, stemEl(bazi[k].stem))]++; roleCnt[rel(me, brEl(bazi[k].branch))]++; });
    const dsj = Number.isFinite(bazi.daysSinceJie) ? bazi.daysSinceJie : 15;
    const sasa = sasaStem(bazi.month.branch, dsj);
    const sasaRole = rel(me, stemEl(sasa));
    const deukRyeong = sasaRole === 0 || sasaRole === 4;
    const roots = pillars.filter(k => ZANG[bazi[k].branch].some(st => stemEl(st) === me));
    const deukJi = roots.length > 0;
    const help = roleCnt[0] + roleCnt[4], against = roleCnt[1] + roleCnt[2] + roleCnt[3];
    const deukSe = help >= against;
    let label, strong;
    if (deukRyeong && (deukJi || deukSe)) { label = '신강'; strong = true; }
    else if (!deukRyeong && !(deukJi && deukSe)) { label = '신약'; strong = false; }
    else { strong = deukRyeong; label = strong ? '중화(신강 쪽)' : '중화(신약 쪽)'; }
    // 억부용신 (세력 비교는 드러난 글자 수 + 월령 사령 1)
    const roleW = roleCnt.slice(); roleW[sasaRole] += 1;
    let yong, hee, gi, gu;
    if (strong) {
      if (roleW[4] > roleW[0]) { yong = 2; hee = 1; gi = 0; gu = 4; }          // 인성 과다(土多金埋) → 재성으로 인성을 누름
      else if (roleW[3] > 0) { yong = 3; hee = 2; gi = 1; gu = 4; }           // 비겁 과다·관성 있음(金旺得火) → 관성
      else { yong = 1; hee = 2; gi = 4; gu = 0; }                              // 비겁 과다·관성 없음(強金得水) → 식상으로 설기
    } else {
      const drain = [1, 2, 3].sort((a, b) => roleW[b] - roleW[a])[0];
      if (drain === 2) { yong = 0; hee = 4; gi = 3; gu = 2; }                 // 재성 과다 → 비겁으로 감당
      else { yong = 4; hee = 0; gi = 2; gu = drain; }                          // 관성·식상 과다 → 인성(衰則喜幫喜助)
    }
    const k = label.startsWith('중화') ? 0.5 : 1;                             // 중화면 희기를 약하게
    const favRole = [0, 0, 0, 0, 0];
    favRole[yong] = 1; favRole[hee] = 0.6; favRole[gi] = -1; favRole[gu] = -0.6;
    for (let r = 0; r < 5; r++) favRole[r] *= k;
    const fav = [0, 0, 0, 0, 0];
    for (let r = 0; r < 5; r++) fav[eOf(r)] = favRole[r];
    const sorted = [0, 1, 2, 3, 4].sort((a, b) => counts[a] - counts[b]);
    return {
      me, counts, strong, label, fav, favRole, roleW, roleCnt,
      deukRyeong, deukJi, deukSe, roots, sasa, sasaDay: Math.floor(dsj) + 1, help, against,
      yongEl: eOf(yong), heeEl: eOf(hee), giEl: eOf(gi), guEl: eOf(gu),
      yongRole: ROLE[yong], heeRole: ROLE[hee], giRole: ROLE[gi], guRole: ROLE[gu],
      weakest: sorted[0], strongest: sorted[4], timeKnown
    };
  }

  const HE = (a, b) => mod(a + b, 12) === 1;               // 육합
  const CHONG = (a, b) => Math.abs(a - b) === 6;            // 충
  const SAMHAP = (a, b) => a !== b && a % 4 === b % 4;      // 삼합(반합)
  const HAE = (a, b) => mod(a + b, 12) === 7;               // 해
  const XING_PAIRS = ['2-5', '5-8', '8-2', '1-10', '10-7', '7-1', '0-3', '3-0', '4-4', '6-6', '9-9', '11-11'];
  const XING = (a, b) => XING_PAIRS.includes(`${a}-${b}`) || XING_PAIRS.includes(`${b}-${a}`);
  const STEM_HE = (a, b) => Math.abs(a - b) === 5;
  const STEM_CHONG = (a, b) => Math.abs(a - b) === 6 && Math.min(a, b) <= 3;
  // 역마: 『三命通會』 卷3 「論驛馬」 — 寅午戌 馬在申, 申子辰 馬在寅, 巳酉丑 馬在亥, 亥卯未 馬在巳.
  const yeokmaOf = (b) => [2, 11, 8, 5][b % 4];
  // 도화(咸池): 『三命通會』 卷2 「論咸池」 — 寅午戌卯, 巳酉丑午, 申子辰酉, 亥卯未子 (장생 다음 목욕지).
  const DOHWA = [9, 6, 3, 0];   // 신자진→酉, 사유축→午, 인오술→卯, 해묘미→子
  const dohwaOf = (b) => DOHWA[b % 4];

  const POS = { year: '년지', month: '월지', day: '일지', hour: '시지' };
  const W = { year: 0.6, month: 1.0, day: 1.15, hour: 0.7 };

  /**
   * 어떤 시기 간지(stem, branch)가 원국에 미치는 영향 점수.
   * 반환: { total, cats:{wealth,career,love,exam,move,health}, reasons:[...], stemRole, branchRole }
   */
  // 시기 점수: 喜忌 방향은 고전(淵海子平 論日爲主 「干旺宜行衰運 干弱宜旺運」, 滴天髓 衰旺論)을 따르되,
  // 가중치 숫자(38/44/7/11/5/3)는 고전에 없는 앱의 표시 모델임 — 화면에도 그대로 밝힘.
  function scorePeriod(bazi, an, stem, branch, gender) {
    const me = an.me;
    const se = stemEl(stem), be = brEl(branch);
    const sRole = rel(me, se), bRole = rel(me, be);
    // 지지는 지장간 비율대로 오행을 나눠 유불리를 합산 (예: 辰 = 목0.3·수0.1·토0.6)
    let total = 38 * an.fav[se] + 44 * brMix(branch).reduce((acc, f, e) => acc + f * an.fav[e], 0);
    const reasons = [];
    const favTxt = (e) => e === an.yongEl ? '용신' : e === an.heeEl ? '희신' : e === an.giEl ? '기신' : e === an.guEl ? '구신' : '한신';
    reasons.push(`천간 ${SH[stem]}=${ROLE[sRole]}(${ELH[se]}·${favTxt(se)})`);
    reasons.push(`지지 ${BH[branch]}=${ROLE[bRole]}(${ELH[be]}·${favTxt(be)})`);
    let chongCnt = 0, xingCnt = 0, heDay = false, chongDay = false;
    const keys = an.timeKnown ? ['year', 'month', 'day', 'hour'] : ['year', 'month', 'day'];
    keys.forEach(k => {
      const nb = bazi[k].branch, w = W[k];
      if (HE(branch, nb)) { total += 7 * w; reasons.push(`${POS[k]} ${BH[nb]}와 육합`); if (k === 'day') heDay = true; }
      if (CHONG(branch, nb)) { total -= 11 * w; chongCnt++; reasons.push(`${POS[k]} ${BH[nb]}와 충`); if (k === 'day') chongDay = true; }
      if (XING(branch, nb)) { total -= 5 * w; xingCnt++; reasons.push(`${POS[k]} ${BH[nb]}와 형`); }
      if (HAE(branch, nb)) { total -= 3 * w; }
      if (SAMHAP(branch, nb)) { total += 3 * w; }
    });
    if (STEM_HE(stem, bazi.day.stem)) { total += 5; reasons.push(`일간 ${SH[bazi.day.stem]}와 천간합`); }
    if (STEM_CHONG(stem, bazi.day.stem)) { total -= 6; reasons.push(`일간 ${SH[bazi.day.stem]}와 천간충`); }
    total = Math.round(Math.max(-95, Math.min(95, total)));

    const has = (r) => sRole === r || bRole === r;
    const ok = (r) => an.favRole[r] >= 0 ? 1 : 0.35;
    const clamp = (v) => Math.round(Math.max(-95, Math.min(95, v)));
    const sangGwan = (sRole === 1 && (stem % 2) !== (bazi.day.stem % 2));
    const spouseRole = gender === 'F' ? 3 : 2;
    const isMa = keys.some(k => yeokmaOf(bazi[k].branch) === branch);
    const isDohwa = keys.some(k => dohwaOf(bazi[k].branch) === branch);
    const cats = {
      wealth: clamp(total * 0.5 + (has(2) ? 26 * ok(2) : 0) + (has(1) && an.favRole[2] >= 0 ? 8 : 0) - (has(0) ? 14 : 0)),
      career: clamp(total * 0.5 + (has(3) ? 24 * ok(3) : 0) + (has(4) ? 6 : 0) - (sangGwan ? 12 : 0)),
      love: clamp(total * 0.45 + (has(spouseRole) ? 22 * ok(spouseRole) : 0) + (heDay ? 14 : 0) - (chongDay ? 18 : 0) + (isDohwa ? 8 : 0)),
      exam: clamp(total * 0.5 + (has(4) ? 26 * ok(4) : 0) - (has(2) ? 10 : 0) + (has(1) ? 5 : 0)),
      move: clamp(total * 0.5 + (isMa ? 14 : 0) - (chongDay ? 8 : 0) + (chongCnt && !chongDay ? 4 : 0)),
      health: clamp(total * 0.6 - 9 * (chongCnt + xingCnt) - ((an.counts[se] >= 3 || an.counts[be] >= 3) ? 10 : 0) + (an.counts[se] === 0 || an.counts[be] === 0 ? 4 : 0))
    };
    const flags = { isMa, isDohwa, heDay, chongDay, sangGwan, chongCnt, xingCnt };
    return { total, cats, reasons, stemRole: ROLE[sRole], branchRole: ROLE[bRole], flags };
  }

  // ================= 구성기학 =================
  // 구성의 괘 상(象)·덕(德): 『周易』 「說卦傳」(乾健也 坤順也 震動也 巽入也 坎陷也 離麗也 艮止也 兌說也 / 乾爲天 坤爲地…).
  const NINE = [null,
    { n: '일백수성', h: '一白水星', el: 4, desc: '감(坎)괘의 별. 「坎陷也」·「坎爲水」 — 물처럼 낮은 곳으로 스며드는 인내와 깊은 사려, 어려움을 지나가는 힘을 봅니다.' },
    { n: '이흑토성', h: '二黒土星', el: 2, desc: '곤(坤)괘의 별. 「坤順也」·「坤爲地」 — 땅처럼 받아들이고 따르며 길러 내는 성실함을 봅니다.' },
    { n: '삼벽목성', h: '三碧木星', el: 0, desc: '진(震)괘의 별. 「震動也」·「震爲雷」 — 우레처럼 먼저 움직여 일을 일으키는 추진력을 봅니다.' },
    { n: '사록목성', h: '四緑木星', el: 0, desc: '손(巽)괘의 별. 「巽入也」·「巽爲木 爲風」 — 바람처럼 부드럽게 스며들어 두루 통하는 힘을 봅니다.' },
    { n: '오황토성', h: '五黄土星', el: 2, desc: '중궁(中宮)의 별. 괘가 없는 가운데 자리로, 낙서(洛書)의 5처럼 사방을 거느리는 중심의 기운을 봅니다.' },
    { n: '육백금성', h: '六白金星', el: 3, desc: '건(乾)괘의 별. 「乾健也」·「乾爲天」 — 하늘처럼 쉬지 않고 굳건한 기운을 봅니다.' },
    { n: '칠적금성', h: '七赤金星', el: 3, desc: '태(兌)괘의 별. 「兌說也」·「兌爲澤 爲口舌」 — 연못처럼 기쁨을 나누고 말로 통하는 기운을 봅니다.' },
    { n: '팔백토성', h: '八白土星', el: 2, desc: '간(艮)괘의 별. 「艮止也」·「艮爲山」 — 산처럼 멈출 때 멈추고, 끝과 시작이 이어지는(「成終而所成始也」) 기운을 봅니다.' },
    { n: '구자화성', h: '九紫火星', el: 1, desc: '리(離)괘의 별. 「離麗也」·「離爲火 爲日」 — 불처럼 밝게 드러나고 붙어 빛나는 기운을 봅니다.' }
  ];
  const yearStarOf = (sajuYear) => (mod(11 - mod(sajuYear, 9), 9) || 9);
  const LOSHU_FLY = [5, 6, 7, 8, 9, 1, 2, 3, 4];
  const OPP = { 1: 9, 9: 1, 2: 8, 8: 2, 3: 7, 7: 3, 4: 6, 6: 4, 5: 5 };
  const BRANCH_PALACE = [1, 8, 8, 3, 4, 4, 9, 2, 2, 7, 6, 6];
  function flyBoard(center) {
    const board = {};
    LOSHU_FLY.forEach((p, i) => { board[p] = mod(center - 1 + i, 9) + 1; });
    return board; // palace -> star
  }
  function nineStar(bazi, targetYear) {
    const honmei = yearStarOf(bazi.baziYear);
    const start = { 1: 8, 4: 8, 7: 8, 3: 5, 6: 5, 9: 5, 2: 2, 5: 2, 8: 2 }[honmei];
    const mIdx = mod(bazi.month.branch - 2, 12);
    const getsu = mod(start - 1 - mIdx, 9) + 1;
    // 기준 연도 연반 (입춘 기준: 7월 1일 시점 간지로 판단)
    const tp = SE.pillarsForDate(targetYear, 7, 1);
    const center = yearStarOf(tp.baziYear);
    const board = flyBoard(center);
    const palaceOf = (star) => +Object.keys(board).find(p => board[p] === star);
    const p5 = palaceOf(5);
    const bad = {};
    const addBad = (p, why) => { if (p && p !== 5) (bad[p] = bad[p] || []).push(why); };
    addBad(p5, '오황살');
    addBad(OPP[p5], '암검살');
    const pMe = palaceOf(honmei);
    addBad(pMe, '본명살');
    addBad(OPP[pMe], '본명적살');
    addBad(BRANCH_PALACE[(tp.year.branch + 6) % 12], '세파');
    const myEl = NINE[honmei].el;
    const goods = [];
    for (let p = 1; p <= 9; p++) {
      if (p === 5 || bad[p]) continue;
      const st = board[p];
      if (st === 5) continue;
      const r = rel(myEl, NINE[st].el);
      let grade = null;
      if (r === 4) grade = { lv: 3, t: '생기(生氣) 최대길' };
      else if (r === 0) grade = { lv: 2, t: '비화(比和) 길' };
      else if (r === 1) grade = { lv: 1, t: '퇴기(退氣) 소길' };
      if (grade) goods.push({ palace: p, dir: DIR8[p], star: st, ...grade });
    }
    goods.sort((a, b) => b.lv - a.lv);
    return {
      honmei, getsu, honmeiInfo: NINE[honmei], getsuInfo: NINE[getsu],
      targetYear, center, board, bad, goods, NINE, DIR8,
      bestDir: goods.length ? goods.filter(g => g.lv === goods[0].lv).map(g => g.dir).join('·') : '없음(올해는 근거리 활동 권장)'
    };
  }

  // ================= 주역 64괘 / 매화역수 =================
  // 선천수: 1乾 2兌 3離 4震 5巽 6坎 7艮 8坤
  const TRI = [null,
    { h: '乾', k: '건', nat: '천', img: '하늘', el: 3, lines: [1, 1, 1] },
    { h: '兌', k: '태', nat: '택', img: '연못', el: 3, lines: [1, 1, 0] },
    { h: '離', k: '리', nat: '화', img: '불', el: 1, lines: [1, 0, 1] },
    { h: '震', k: '진', nat: '뢰', img: '우레', el: 0, lines: [1, 0, 0] },
    { h: '巽', k: '손', nat: '풍', img: '바람', el: 0, lines: [0, 1, 1] },
    { h: '坎', k: '감', nat: '수', img: '물', el: 4, lines: [0, 1, 0] },
    { h: '艮', k: '간', nat: '산', img: '산', el: 2, lines: [0, 0, 1] },
    { h: '坤', k: '곤', nat: '지', img: '땅', el: 2, lines: [0, 0, 0] }
  ];
  const triOfLines = (l) => TRI.findIndex(t => t && t.lines[0] === l[0] && t.lines[1] === l[1] && t.lines[2] === l[2]);
  // [번호, 괘명(한글), 괘명(한자), 상괘, 하괘, 풀이, 조언]
  const HEX = [
    [1, '건', '乾', 1, 1, '강건한 기운이 가득해 스스로 힘써 나아가면 크게 형통합니다.', '자만을 경계하고 꾸준함을 유지하세요.'],
    [2, '곤', '坤', 8, 8, '땅처럼 받아들이고 따르는 덕으로 성취합니다. 앞서기보다 뒷받침할 때 길합니다.', '주도권 다툼보다 협력과 인내를 택하세요.'],
    [3, '둔', '屯', 6, 4, '싹이 막 돋는 어려운 시작입니다. 기반을 다지며 도와줄 사람을 구하세요.', '서두르지 말고 조력자를 먼저 확보하세요.'],
    [4, '몽', '蒙', 7, 6, '아직 어리고 미숙한 때입니다. 배우고 가르침을 구하면 길이 열립니다.', '모르는 것은 묻고 기초부터 다지세요.'],
    [5, '수', '需', 6, 1, '구름이 하늘에 올라 비를 기다리는 형상입니다. 때를 기다리면 이룹니다.', '조급함을 버리고 준비하며 기다리세요.'],
    [6, '송', '訟', 1, 6, '다툼과 소송의 괘입니다. 끝까지 다투면 흉하니 중간에 멈추는 것이 길합니다.', '시비는 조정·합의로 마무리하세요.'],
    [7, '사', '師', 8, 6, '무리를 이끄는 군대의 괘입니다. 원칙과 바른 지도자가 있어야 이깁니다.', '규율과 명분을 세우고 움직이세요.'],
    [8, '비', '比', 6, 8, '서로 친하게 돕는 괘입니다. 믿을 만한 사람과 일찍 손잡으면 길합니다.', '좋은 인연에 먼저 다가가세요.'],
    [9, '소축', '小畜', 5, 1, '작게 쌓고 잠시 멈추는 때입니다. 큰일은 아직 이르니 내실을 쌓으세요.', '작은 성과를 모으며 때를 보세요.'],
    [10, '리', '履', 1, 2, '호랑이 꼬리를 밟듯 조심스러운 걸음입니다. 예의를 지키면 위험을 피합니다.', '윗사람을 대할 때 예를 갖추세요.'],
    [11, '태', '泰', 8, 1, '하늘과 땅이 통하여 크게 태평한 때입니다. 소통이 잘되어 일이 순조롭습니다.', '좋은 때일수록 다음을 대비하세요.'],
    [12, '비', '否', 1, 8, '하늘과 땅이 막혀 통하지 않는 때입니다. 물러나 덕을 지키며 기다리세요.', '무리한 확장은 피하고 몸을 낮추세요.'],
    [13, '동인', '同人', 1, 3, '뜻이 같은 사람들이 모이는 괘입니다. 공정하게 열린 협력이 길합니다.', '사사로움 없이 함께할 사람을 모으세요.'],
    [14, '대유', '大有', 3, 1, '크게 소유하는 풍요의 괘입니다. 겸손하게 나누면 복이 오래갑니다.', '성과를 나누고 베풀수록 더 커집니다.'],
    [15, '겸', '謙', 8, 7, '겸손의 괘입니다. 높으면서도 낮추면 끝까지 형통합니다.', '공을 내세우지 말고 몸을 낮추세요.'],
    [16, '예', '豫', 4, 8, '즐거움과 미리 대비함의 괘입니다. 사람들의 호응을 얻어 일을 일으키기 좋습니다.', '들뜨지 말고 미리 계획을 세우세요.'],
    [17, '수', '隨', 2, 4, '때와 사람을 따르는 괘입니다. 바르게 따르면 허물이 없습니다.', '고집보다 흐름을 따르되 바른 쪽을 택하세요.'],
    [18, '고', '蠱', 7, 5, '오래 묵어 썩은 것을 바로잡는 괘입니다. 쇄신하면 다시 형통합니다.', '묵은 문제를 미루지 말고 정리하세요.'],
    [19, '림', '臨', 8, 2, '다가가 임하는 괘입니다. 기운이 커지는 때이니 적극적으로 나서세요.', '좋은 때가 길지 않으니 지금 움직이세요.'],
    [20, '관', '觀', 5, 8, '살펴보고 보여주는 괘입니다. 행동보다 관찰과 본보기가 중요합니다.', '판단 전에 충분히 지켜보세요.'],
    [21, '서합', '噬嗑', 3, 4, '입안의 걸림돌을 깨물어 없애는 괘입니다. 장애를 결단력 있게 해결합니다.', '원칙과 기준을 분명히 세우세요.'],
    [22, '비', '賁', 7, 3, '꾸밈의 괘입니다. 겉모습을 다듬되 본질이 앞서야 길합니다.', '작은 일은 꾸며도 좋으나 큰일은 실속을 보세요.'],
    [23, '박', '剝', 7, 8, '깎여 나가는 괘입니다. 나아가지 말고 지키며 때를 기다려야 합니다.', '새 일을 벌이지 말고 손실을 막으세요.'],
    [24, '복', '復', 8, 4, '양기가 다시 돌아오는 괘입니다. 회복과 새 출발의 기운이 있습니다.', '작게 다시 시작하면 점점 커집니다.'],
    [25, '무망', '无妄', 1, 4, '거짓 없는 자연스러움의 괘입니다. 바르게 하면 길하고 꾀를 쓰면 탈이 납니다.', '요행을 바라지 말고 정도를 지키세요.'],
    [26, '대축', '大畜', 7, 1, '크게 쌓는 괘입니다. 실력과 자산을 축적하면 큰 내를 건넙니다.', '배움과 저축에 힘쓰세요.'],
    [27, '이', '頤', 7, 4, '기르는 괘입니다. 말과 먹는 것을 삼가고 바르게 길러야 합니다.', '건강과 말조심을 챙기세요.'],
    [28, '대과', '大過', 2, 5, '대들보가 휘는 지나침의 괘입니다. 무게를 덜고 비상한 대책이 필요합니다.', '과부하를 줄이고 도움을 청하세요.'],
    [29, '감', '坎', 6, 6, '거듭된 험난함의 괘입니다. 믿음을 지키며 침착하게 빠져나와야 합니다.', '위험을 피하고 원칙대로 대응하세요.'],
    [30, '리', '離', 3, 3, '밝음이 붙어 빛나는 괘입니다. 바른 것에 의지하면 이름이 드러납니다.', '좋은 사람·원칙에 기대어 빛나세요.'],
    [31, '함', '咸', 2, 7, '서로 느끼고 감응하는 괘입니다. 인연과 소통이 자연스럽게 이뤄집니다.', '진심으로 다가가면 통합니다.'],
    [32, '항', '恆', 4, 5, '변함없이 오래가는 괘입니다. 한결같음이 성공의 열쇠입니다.', '방향을 자주 바꾸지 마세요.'],
    [33, '둔', '遯', 1, 7, '물러나 피하는 괘입니다. 때가 불리하니 한발 물러서야 보전합니다.', '정면 대결보다 후퇴·관망이 낫습니다.'],
    [34, '대장', '大壯', 4, 1, '크게 왕성한 괘입니다. 힘이 넘칠 때 바름을 지켜야 탈이 없습니다.', '힘자랑을 삼가고 절제하세요.'],
    [35, '진', '晉', 3, 8, '해가 땅 위로 떠오르는 나아감의 괘입니다. 인정받고 승진하기 좋습니다.', '적극적으로 자신을 드러내세요.'],
    [36, '명이', '明夷', 8, 3, '밝음이 땅속에 숨은 괘입니다. 재능을 감추고 어려움을 견뎌야 합니다.', '드러내지 말고 실력을 숨겨 지키세요.'],
    [37, '가인', '家人', 5, 3, '집안 사람의 괘입니다. 가정·조직 내부의 질서가 바로 서면 밖도 길합니다.', '가까운 관계부터 정돈하세요.'],
    [38, '규', '睽', 3, 2, '서로 어긋나는 괘입니다. 큰일보다 작은 일에서 길합니다.', '차이를 인정하고 작은 합의부터 이루세요.'],
    [39, '건', '蹇', 6, 7, '절름발이 걸음의 어려움입니다. 멈추고 돌아보며 귀인을 만나야 합니다.', '무리하게 나아가지 말고 도움을 구하세요.'],
    [40, '해', '解', 4, 6, '얽힌 것이 풀리는 괘입니다. 어려움이 해소되니 빨리 정리하면 길합니다.', '풀린 일은 미루지 말고 마무리하세요.'],
    [41, '손', '損', 7, 2, '덜어내는 괘입니다. 아래를 덜어 위를 보태듯 손해가 훗날 이익이 됩니다.', '불필요한 것을 줄이세요.'],
    [42, '익', '益', 5, 4, '보태어 이롭게 하는 괘입니다. 큰일을 하기 좋고 도움이 들어옵니다.', '좋은 기회는 과감히 잡으세요.'],
    [43, '쾌', '夬', 2, 1, '결단하여 터뜨리는 괘입니다. 공개적이고 단호하게 문제를 처리해야 합니다.', '결단하되 극단으로 치닫지 마세요.'],
    [44, '구', '姤', 1, 5, '뜻밖의 만남의 괘입니다. 강한 상대에 휘둘리지 않도록 경계하세요.', '쉽게 들어온 인연·제안은 신중히.'],
    [45, '췌', '萃', 2, 8, '모여드는 괘입니다. 사람과 재물이 모이니 큰일을 도모하기 좋습니다.', '모임을 이끌되 대비책도 갖추세요.'],
    [46, '승', '升', 8, 5, '땅속 나무가 자라 오르는 괘입니다. 차근차근 올라가 성장합니다.', '단계를 밟아 꾸준히 오르세요.'],
    [47, '곤', '困', 2, 6, '연못에 물이 빠진 곤궁의 괘입니다. 말보다 행동과 인내로 견뎌야 합니다.', '변명보다 묵묵히 버티세요.'],
    [48, '정', '井', 6, 5, '우물의 괘입니다. 변하지 않는 근본을 지키고 남에게 베풀면 길합니다.', '기본 역량을 갈고닦으세요.'],
    [49, '혁', '革', 2, 3, '바꾸는 혁신의 괘입니다. 때가 무르익었으니 과감히 고치세요.', '바꿀 때는 명분과 시기를 갖추세요.'],
    [50, '정', '鼎', 3, 5, '솥의 괘입니다. 새것을 이루고 인재를 기르니 크게 길합니다.', '새 체계를 세우고 사람을 키우세요.'],
    [51, '진', '震', 4, 4, '거듭된 우레의 괘입니다. 놀랄 일이 있으나 침착하면 오히려 복이 됩니다.', '충격에 당황하지 말고 점검하세요.'],
    [52, '간', '艮', 7, 7, '산처럼 멈추는 괘입니다. 멈출 때 멈추면 허물이 없습니다.', '지금은 쉬고 정리할 때입니다.'],
    [53, '점', '漸', 5, 7, '점진적으로 나아가는 괘입니다. 순서를 지키면 혼인·승진에 길합니다.', '단계와 절차를 지키세요.'],
    [54, '귀매', '歸妹', 4, 2, '순서가 어긋난 혼인의 괘입니다. 서두르면 흉하니 분수를 지키세요.', '감정에 휩쓸린 결정은 피하세요.'],
    [55, '풍', '豐', 4, 3, '풍성함이 절정인 괘입니다. 가득 차면 기우니 한낮의 해처럼 베푸세요.', '정점에서 다음을 준비하세요.'],
    [56, '려', '旅', 3, 7, '나그네의 괘입니다. 낯선 곳에서는 겸손하고 조심해야 길합니다.', '이동·출장은 소박하게 처신하세요.'],
    [57, '손', '巽', 5, 5, '바람처럼 스며드는 괘입니다. 유순하게 따르고 윗사람을 만나면 이롭습니다.', '부드럽게 설득하세요.'],
    [58, '태', '兌', 2, 2, '기쁨의 괘입니다. 대화와 즐거움으로 사람을 얻습니다.', '말은 즐겁게 하되 진실하게 하세요.'],
    [59, '환', '渙', 5, 6, '흩어지는 괘입니다. 흩어진 마음과 일을 다시 모으면 형통합니다.', '구심점을 세우고 갈등을 풀어주세요.'],
    [60, '절', '節', 6, 2, '절제의 괘입니다. 알맞게 절제하면 형통하나 지나치면 괴롭습니다.', '지출과 욕심을 적당히 조절하세요.'],
    [61, '중부', '中孚', 5, 2, '속에서 우러난 믿음의 괘입니다. 진실함이 사람과 일을 움직입니다.', '약속과 신뢰를 지키세요.'],
    [62, '소과', '小過', 4, 7, '조금 지나침의 괘입니다. 작은 일은 되지만 큰일은 이롭지 않습니다.', '높이 오르기보다 낮게 머무르세요.'],
    [63, '기제', '旣濟', 6, 3, '이미 이루어진 괘입니다. 처음엔 길하나 끝에 어지러울 수 있으니 지키세요.', '완성 후 방심하지 마세요.'],
    [64, '미제', '未濟', 3, 6, '아직 이루지 못한 괘입니다. 끝까지 신중하면 마침내 이룹니다.', '마무리 직전일수록 조심하세요.']
  ];
  // 『周易』 經文: vendor/zhouyi-data.js (괘 한자명 → [卦辭, 初爻…上爻 爻辭, 大象])
  const ZY = () => root.ZhouyiData || (typeof require === 'function' ? (() => { try { return require('../vendor/zhouyi-data.js'); } catch (e) { return null; } })() : null);
  function hexOf(upper, lower) {
    const h = HEX.find(x => x[3] === upper && x[4] === lower);
    const U = TRI[upper], L = TRI[lower];
    const full = (upper === lower ? `중${U.nat}` : `${U.nat}${L.nat}`) + h[1];
    const zy = ZY(); const txt = zy && zy[h[2]];
    return { num: h[0], short: h[1], hanja: h[2], name: `${full} (${h[2]})`, full, meaning: h[5], advice: h[6], upper, lower, lines: [...L.lines, ...U.lines], ci: txt ? txt[0] : '', yao: txt ? txt.slice(1, 7) : [], xiang: txt ? (txt[7] || '') : '' };
  }
  function hexOfLines(lines) { return hexOf(triOfLines(lines.slice(3, 6)), triOfLines(lines.slice(0, 3))); }

  function meihua(lunar, hourBranch) {
    const yNum = mod(lunar.y - 4, 12) + 1;
    const sum = yNum + lunar.m + lunar.d;
    const upper = mod(sum, 8) || 8;
    const lower = mod(sum + hourBranch + 1, 8) || 8;
    const moving = (mod(sum + hourBranch + 1, 6) || 6) - 1; // 0~5
    const ben = hexOf(upper, lower);
    const lines = ben.lines;
    const bianLines = lines.slice(); bianLines[moving] = 1 - bianLines[moving];
    const huLines = [lines[1], lines[2], lines[3], lines[2], lines[3], lines[4]];
    const bian = hexOfLines(bianLines), hu = hexOfLines(huLines);
    const tiIsUpper = moving < 3;
    const ti = tiIsUpper ? upper : lower, yo = tiIsUpper ? lower : upper;
    const r = rel(TRI[ti].el, TRI[yo].el);
    const tiyong = [
      { k: '비화', t: '체·용이 같은 기운(比和)이라 순조롭고 길합니다.', s: 1 },
      { k: '체생용', t: '체가 용을 생하여(體生用) 내 힘이 빠져나가니 소모·지출에 주의해야 합니다.', s: -1 },
      { k: '체극용', t: '체가 용을 극하여(體剋用) 내가 상황을 제어하니 길합니다(다소 수고 필요).', s: 1 },
      { k: '용극체', t: '용이 체를 극하여(用剋體) 외부 압력이 크니 흉합니다. 신중해야 합니다.', s: -2 },
      { k: '용생체', t: '용이 체를 생하여(用生體) 밖에서 도움이 들어오니 크게 길합니다.', s: 2 }
    ][r];
    const vr = rel(TRI[ti].el, TRI[tiIsUpper ? bian.lower : bian.upper].el);
    return {
      method: `${lunar.leap ? `[윤${lunar.m}월 → 원문에 윤달 규정이 없어 본달 ${lunar.m}월 수를 씀] ` : ''}연지수 ${yNum}(${BH[yNum - 1]}) + 월 ${lunar.m} + 일 ${lunar.d} = ${sum} → 상괘 ${sum}÷8 나머지 ${upper}(${TRI[upper].h}), 하괘 (${sum}+시 ${hourBranch + 1})÷8 나머지 ${lower}(${TRI[lower].h}), 동효 (${sum + hourBranch + 1})÷6 → 제${moving + 1}효`,
      ben, hu, bian, lines, bianLines, huLines, moving, ti, yo, tiIsUpper, tiyong,
      bianOutlook: ['비화', '체생용', '체극용', '용극체', '용생체'][vr],
      TRI
    };
  }

  // ================= 육효 납갑 =================
  const NAJIA = { // [내괘 3효(간,지)..., 외괘 3효]
    1: [[0, 0], [0, 2], [0, 4], [8, 6], [8, 8], [8, 10]],
    8: [[1, 7], [1, 5], [1, 3], [9, 1], [9, 11], [9, 9]],
    4: [[6, 0], [6, 2], [6, 4], [6, 6], [6, 8], [6, 10]],
    5: [[7, 1], [7, 11], [7, 9], [7, 7], [7, 5], [7, 3]],
    6: [[4, 2], [4, 4], [4, 6], [4, 8], [4, 10], [4, 0]],
    3: [[5, 3], [5, 1], [5, 11], [5, 9], [5, 7], [5, 5]],
    7: [[2, 4], [2, 6], [2, 8], [2, 10], [2, 0], [2, 2]],
    2: [[3, 5], [3, 3], [3, 1], [3, 11], [3, 9], [3, 7]]
  };
  const PALACE_ORDER = [1, 2, 3, 4, 5, 6, 7, 8];
  const SIX_REL = ['형제', '자손', '처재', '관귀', '부모'];
  const SIX_GOD = ['청룡', '주작', '구진', '등사', '백호', '현무'];
  function findPalace(lines) {
    for (const p of PALACE_ORDER) {
      const base = [...TRI[p].lines, ...TRI[p].lines];
      const seq = [];
      seq.push({ l: base.slice(), se: 6, kind: '본궁(本宮)' });
      let cur = base.slice();
      for (let i = 0; i < 5; i++) { cur = cur.slice(); cur[i] = 1 - cur[i]; seq.push({ l: cur, se: i + 1, kind: `${i + 1}세` }); }
      const you = cur.slice(); you[3] = 1 - you[3]; seq.push({ l: you, se: 4, kind: '유혼(遊魂)' });
      const gui = you.slice(); gui[0] = base[0]; gui[1] = base[1]; gui[2] = base[2]; seq.push({ l: gui, se: 3, kind: '귀혼(歸魂)' });
      for (const s of seq) if (s.l.every((v, i) => v === lines[i])) return { palace: p, se: s.se, kind: s.kind };
    }
    return null;
  }
  function najiaOf(lines) {
    const lower = triOfLines(lines.slice(0, 3)), upper = triOfLines(lines.slice(3, 6));
    return [0, 1, 2].map(i => NAJIA[lower][i]).concat([3, 4, 5].map(i => NAJIA[upper][i]));
  }
  function liuyao(lines, movingSet, ctx) {
    const pal = findPalace(lines);
    const palEl = TRI[pal.palace].el;
    const nj = najiaOf(lines);
    const godStart = [0, 0, 1, 1, 2, 3, 4, 4, 5, 5][ctx.dayStem];
    const eung = mod(pal.se - 1 + 3, 6) + 1;
    const bianLines = lines.map((v, i) => movingSet.includes(i) ? 1 - v : v);
    const bianNj = najiaOf(bianLines);
    const xun = mod(ctx.dayBranch - ctx.dayStem, 12);
    const kong = [(xun + 10) % 12, (xun + 11) % 12];
    const yaos = nj.map(([s, b], i) => {
      const e = brEl(b);
      const r = SIX_REL[rel(palEl, e)];
      return {
        pos: i + 1, yang: lines[i] === 1, stem: s, branch: b, gz: gz(s, b), el: e, rel: r,
        god: SIX_GOD[mod(godStart + i, 6)], se: pal.se === i + 1, eung: eung === i + 1,
        moving: movingSet.includes(i), kong: kong.includes(b),
        bian: movingSet.includes(i) ? { gz: gz(bianNj[i][0], bianNj[i][1]), rel: SIX_REL[rel(palEl, brEl(bianNj[i][1]))] } : null
      };
    });
    // 복신(伏神): 괘에 없는 육친은 본궁 首卦(八純)의 같은 자리 효를 그 효(飛神) 아래에 숨은 것으로 본다.
    //  『卜筮正宗』 「乾宮之首卦名八純 卦財官父子兄俱全 爲本宮下七卦之伏神也」·「姤…卦中獨缺妻財 以乾卦第二爻寅木伏於本卦第二爻亥水之下」, 『火珠林』 「本宮之六親在飛爻之下…爲伏神」
    const present = new Set(yaos.map(y => y.rel));
    const pureNj = najiaOf([...TRI[pal.palace].lines, ...TRI[pal.palace].lines]);
    const fushen = [];
    pureNj.forEach(([s2, b2], i) => { const r2 = SIX_REL[rel(palEl, brEl(b2))]; if (!present.has(r2)) { const f = { pos: i + 1, gz: gz(s2, b2), branch: b2, el: brEl(b2), rel: r2, kong: kong.includes(b2) }; yaos[i].fu = f; fushen.push(f); } });
    // 월건 기준 왕상휴수사
    const wangsang = (e) => {
      const m = brEl(ctx.monthBranch);
      return ['왕(旺)', '휴(休)', '수(囚)', '사(死)', '상(相)'][rel(m, e)];
    };
    return { palace: pal.palace, palaceName: `${TRI[pal.palace].k}궁(${TRI[pal.palace].h}宮·${ELH[palEl]})`, kind: pal.kind, se: pal.se, eung, yaos, kong, fushen, wangsang, hex: hexOfLines(lines), bianHex: movingSet.length ? hexOfLines(bianLines) : null, movingSet: movingSet.slice().sort() };
  }
  const YONGSHIN_REL = { wealth: '처재', career: '관귀', exam: '부모', move: '부모', health: '자손' };
  function liuyaoJudge(ly, domain, gender, ctx) {
    const want = domain === 'love' ? (gender === 'F' ? '관귀' : '처재') : (YONGSHIN_REL[domain] || '처재');
    const cands = ly.yaos.filter(y => y.rel === want);
    if (!cands.length) {
      const fu = (ly.fushen || []).filter(f => f.rel === want);
      const fy = fu[0], fly = fy ? ly.yaos[fy.pos - 1] : null;
      const fr = fy ? rel(fly.el, fy.el) : null;   // 飛神 → 伏神 관계
      const frTxt = fr === 1 ? '비신이 복신을 생해 줌(飛生伏)' : fr === 2 ? '비신이 복신을 극함(飛剋伏)' : fr === 0 ? '비신과 복신이 같은 기운' : fr === 3 ? '복신이 비신을 극함(伏剋飛)' : fr === 4 ? '복신이 비신을 생함(伏生飛)' : '';
      return { want, yao: null, fu: fy || null, text: fy ? `괘 안에 용신(${want})이 드러나지 않아, 본궁 수괘의 제${fy.pos}효 ${fy.gz}가 이 괘 제${fy.pos}효 ${fly.gz} 아래에 복신으로 숨어 있습니다. 월건 기준 ${ly.wangsang(fy.el)}, ${frTxt}${fy.kong ? ', 공망' : ''} → 아직 일이 겉으로 드러나지 않았습니다.` : `괘 안에 용신(${want})이 드러나지 않았습니다.`, score: -10 };
    }
    const pick = cands.find(y => y.moving) || cands.find(y => y.se) || cands[0];
    const ws = ly.wangsang(pick.el);
    let score = { '왕(旺)': 25, '상(相)': 18, '휴(休)': -5, '수(囚)': -12, '사(死)': -20 }[ws];
    const dr = rel(brEl(ctx.dayBranch), pick.el);
    const dayTxt = dr === 1 ? '일진이 생해 줌' : dr === 0 ? '일진과 같은 기운' : dr === 3 ? '일진이 극함' : dr === 4 ? '일진을 생하느라 설기' : '일진을 극함';
    score += { 1: 12, 0: 8, 3: -14, 4: -4, 2: 0 }[dr];
    if (pick.kong) score -= 15;
    if (pick.moving) score += 6;
    if (CHONG(pick.branch, ctx.dayBranch)) score += pick.kong ? 10 : -6;
    const verdict = score >= 20 ? '성사 가능성이 높습니다' : score >= 0 ? '노력하면 이룰 수 있습니다' : score >= -15 ? '지연·장애가 있습니다' : '이번에는 어렵습니다';
    const text = `용신 ${want}효(제${pick.pos}효 ${pick.gz})는 월건 기준 ${ws}, ${dayTxt}${pick.kong ? ', 공망' : ''}${pick.moving ? ', 동효(움직임)' : ''} → ${verdict}.`;
    return { want, yao: pick, text, score };
  }

  // ================= 기문둔갑 (시가기문, 拆補法) =================
  const QM_JU = { // term24 idx -> [양둔?, 상원, 중원, 하원]
    23: [1, 1, 7, 4], 0: [1, 2, 8, 5], 1: [1, 3, 9, 6], 2: [1, 8, 5, 2], 3: [1, 9, 6, 3], 4: [1, 1, 7, 4],
    5: [1, 3, 9, 6], 6: [1, 4, 1, 7], 7: [1, 5, 2, 8], 8: [1, 4, 1, 7], 9: [1, 5, 2, 8], 10: [1, 6, 3, 9],
    11: [0, 9, 3, 6], 12: [0, 8, 2, 5], 13: [0, 7, 1, 4], 14: [0, 2, 5, 8], 15: [0, 1, 4, 7], 16: [0, 9, 3, 6],
    17: [0, 7, 1, 4], 18: [0, 6, 9, 3], 19: [0, 5, 8, 2], 20: [0, 6, 9, 3], 21: [0, 5, 8, 2], 22: [0, 4, 7, 1]
  };
  const QM_STEMS = [4, 5, 6, 7, 8, 9, 3, 2, 1]; // 戊己庚辛壬癸丁丙乙
  const QM_STAR = { 1: '천봉', 2: '천예', 3: '천충', 4: '천보', 5: '천금', 6: '천심', 7: '천주', 8: '천임', 9: '천영' };
  const QM_STAR_H = { 1: '天蓬', 2: '天芮', 3: '天沖', 4: '天輔', 5: '天禽', 6: '天心', 7: '天柱', 8: '天任', 9: '天英' };
  const QM_DOOR = { 1: '휴문', 8: '생문', 3: '상문', 4: '두문', 9: '경문(景)', 2: '사문', 7: '경문(驚)', 6: '개문' };
  const QM_DOOR_H = { 1: '休', 8: '生', 3: '傷', 4: '杜', 9: '景', 2: '死', 7: '驚', 6: '開' };
  // 팔문: 「煙波釣叟歌」(『欽定協紀辨方書』 卷35 수록) 「八門若遇開休生 諸事逢之總趁情 傷宜捕獵終須獲 杜好邀遮及隱形
  //  景上投書并破陣 驚能擒訟有聲名 若問死門何所主 只宜弔死與行刑」 → 開休生 = 길문, 나머지는 쓰임이 정해진 문, 死는 흉.
  const QM_DOOR_GOOD = { 1: 2, 8: 2, 6: 2, 9: 0, 4: 0, 3: 0, 7: 0, 2: -1 };
  const QM_DOOR_MEAN = { 1: '길문 — 모든 일에 뜻대로', 8: '길문 — 모든 일에 뜻대로', 6: '길문 — 모든 일에 뜻대로', 3: '사냥·추적에 마땅(傷宜捕獵)', 4: '막고 숨는 일에 마땅(杜好邀遮及隱形)', 9: '글을 올리고 진을 깨는 일(景上投書并破陣)', 7: '송사에서 잡아내는 일(驚能擒訟)', 2: '조문·형 집행에만 씀(只宜弔死與行刑)' };
  // 구성 길흉: 같은 노래 「輔禽心星爲上吉 衝任小吉未全亨 大凶蓬芮不堪遇 小凶英柱不精明」
  const QM_STAR_GRADE = { 4: '상길', 5: '상길', 6: '상길', 3: '소길', 8: '소길', 1: '대흉', 2: '대흉', 9: '소흉', 7: '소흉' };
  const QM_GOD = ['직부', '등사', '태음', '육합', '백호', '현무', '구지', '구천'];
  // 8신: 「煙波釣叟歌」 「直符前三六合位 太陰之神在前二 後一宮中爲九天 後二之神爲九地 九天之上好揚兵 九地潛藏好立營
  //  伏兵但向太陰位 若逢六合利逃形」. 직부·등사·백호·현무는 이 노래에 쓰임이 없어 이름만 표시.
  const QM_GOD_MEAN = { '직부': '값하는 별(直符)', '등사': '원문 풀이 없음', '태음': '복병을 두는 자리(伏兵但向太陰位)', '육합': '몸을 숨겨 피하기 좋음(若逢六合利逃形)', '백호': '원문 풀이 없음', '현무': '원문 풀이 없음', '구지': '숨어서 진을 치기 좋음(九地潛藏好立營)', '구천': '군사를 드러내 떨치기 좋음(九天之上好揚兵)' };
  const RING = [1, 8, 3, 4, 9, 2, 7, 6];
  const QM_PALACE_NAME = { 1: '감1궁(북)', 2: '곤2궁(남서)', 3: '진3궁(동)', 4: '손4궁(남동)', 5: '중5궁', 6: '건6궁(북서)', 7: '태7궁(서)', 8: '간8궁(북동)', 9: '리9궁(남)' };
  // 置閏法: 『欽定協紀辨方書』 卷35 「又有置閏之法乃由氣盈而生…正授之後爲超神 超神之後爲置閏 置閏之後爲接氣」
  //  · 符首(甲·己日) 중 上元 符首(甲子·甲午·己卯·己酉)이 한 절기 15일(三元)의 시작.
  //  · 「置閏必在二至之前」: 동지·하지에서만 판단. 定氣는 「當以遠近爲斷」 → 至 앞 上元 符首가 더 가까우면 超神(그날부터 至의 上元),
  //    뒤가 더 가까우면 置閏(그 앞 15일은 大雪·芒種 三元을 거듭 씀).
  //  · 두 至 사이는 15일씩 다음 절기로 넘어간다(「五日都來換一元」 「一氣統三」).
  const ACAL = () => root.AstroCalendar || (typeof require === 'function' ? require('./astro-calendar.js') : null);
  function zhirunJu(moment) {
    const AC = ACAL();
    const J = moment.jdn, d60 = idx60(moment.day.stem, moment.day.branch);
    const i60 = (dn) => mod(d60 + dn - J, 60);
    const kstJdn = (ms) => { const k = new Date(ms + 9 * 3600e3); return SE.jdn(k.getUTCFullYear(), k.getUTCMonth() + 1, k.getUTCDate()); };
    const y = new Date(moment.utcMs).getUTCFullYear();
    const zhis = [];
    for (let yy = y - 1; yy <= y + 1; yy++) for (const k of [11, 23]) zhis.push({ k, d: kstJdn(AC.termUtcMs(yy, k)) });
    zhis.sort((a, b) => a.d - b.d);
    zhis.forEach(z => {
      let p = z.d; while (![0, 15, 30, 45].includes(i60(p))) p--;
      const a = z.d - p; z.S = a < 15 - a ? p : p + 15; z.chao = a < 15 - a;
    });
    let k = zhis.length - 2; while (k > 0 && zhis[k].S > J) k--;
    const z = zhis[k], off = J - z.S, block = Math.floor(off / 15);
    const run = block >= 12;
    const termIdx = (z.k + Math.min(block, 11)) % 24;
    const yuan = Math.floor((off % 15) / 5);
    // 그 절기의 실제 절입일과 상원 부두의 거리 → 正授·超神·接氣 표시
    const shangDay = z.S + Math.min(block, 11) * 15;
    let best = null;
    for (let yy = y - 1; yy <= y + 1; yy++) { const d = kstJdn(AC.termUtcMs(yy, termIdx)); if (!best || Math.abs(d - shangDay) < Math.abs(best - shangDay)) best = d; }
    const diff = shangDay - best;
    const kind = run ? '置閏' : diff === 0 ? '正授' : diff < 0 ? '超神' : '接氣';
    return { termIdx, yuan, kind, diff, run };
  }
  function qimen(moment, method) {
    const zr = method === 'chaibu' ? null : zhirunJu(moment);
    const t = zr ? { idx: zr.termIdx, name: SE.TERM24_NAMES[zr.termIdx] } : moment.term24;
    const ju = QM_JU[t.idx];
    const yang = ju[0] === 1;
    const d60 = idx60(moment.day.stem, moment.day.branch);
    const futou = d60 - (d60 % 5);
    // 拆補法: 부두(符頭: 甲·己일)의 지지로 상·중·하원 판정: 子午卯酉 상원, 寅申巳亥 중원, 辰戌丑未 하원
    const yuan = zr ? zr.yuan : { 0: 0, 6: 0, 3: 0, 9: 0, 2: 1, 8: 1, 5: 1, 11: 1, 4: 2, 10: 2, 1: 2, 7: 2 }[futou % 12];
    const juNum = ju[1 + yuan];
    // 지반
    const earth = {};
    for (let i = 0; i < 9; i++) {
      const p = yang ? mod(juNum - 1 + i, 9) + 1 : mod(juNum - 1 - i, 9) + 1;
      earth[p] = QM_STEMS[i];
    }
    const palaceOfStem = (s) => +Object.keys(earth).find(p => earth[p] === s);
    const h60 = idx60(moment.hour.stem, moment.hour.branch);
    const xunIdx = Math.floor(h60 / 10);
    const yi = [4, 5, 6, 7, 8, 9][xunIdx];
    let p0 = palaceOfStem(yi);
    const zhifuStar = p0;            // 원래 별 번호 = 궁 번호
    const zhishiDoorPalace = p0 === 5 ? 2 : p0;
    const hourStemUse = moment.hour.stem === 0 ? yi : moment.hour.stem;
    let target = palaceOfStem(hourStemUse);
    const p0r = p0 === 5 ? 2 : p0, tr = target === 5 ? 2 : target;
    const shift = mod(RING.indexOf(tr) - RING.indexOf(p0r), 8);
    const heavenStar = {}, heavenStem = {};
    RING.forEach((p, i) => {
      const np = RING[(i + shift) % 8];
      heavenStar[np] = p;
      heavenStem[np] = [earth[p]];
      if (p === 2) { heavenStem[np].push(earth[5]); }
    });
    // 직사(문): 순수(旬首)로부터 지난 시진 수만큼 1~9궁 순서로 이동
    const steps = h60 % 10;
    let dp = p0;
    for (let i = 0; i < steps; i++) dp = yang ? (dp % 9) + 1 : (mod(dp - 2, 9) + 1);
    const doorTarget = dp === 5 ? 2 : dp;
    const dshift = mod(RING.indexOf(doorTarget) - RING.indexOf(zhishiDoorPalace), 8);
    const door = {};
    RING.forEach((p, i) => { door[RING[(i + dshift) % 8]] = p; });
    const god = {};
    const gStart = RING.indexOf(tr);
    for (let i = 0; i < 8; i++) god[RING[mod(gStart + (yang ? i : -i), 8)]] = QM_GOD[i];
    const palaces = {};
    for (let p = 1; p <= 9; p++) {
      palaces[p] = p === 5
        ? { p, name: QM_PALACE_NAME[5], earth: earth[5], center: true }
        : { p, name: QM_PALACE_NAME[p], earth: earth[p], heaven: heavenStem[p], star: heavenStar[p], door: door[p], god: god[p] };
    }
    // 일간 낙궁: 천반에서 일간(甲이면 해당 순의 의)
    const dXun = Math.floor(d60 / 10);
    const dStemUse = moment.day.stem === 0 ? [4, 5, 6, 7, 8, 9][dXun] : moment.day.stem;
    let myPalace = +Object.keys(heavenStem).find(p => heavenStem[p].includes(dStemUse));
    if (!myPalace) myPalace = palaceOfStem(dStemUse) === 5 ? 2 : palaceOfStem(dStemUse);
    const goodDirs = RING.filter(p => QM_DOOR_GOOD[door[p]] >= 2)   // 「八門若遇開休生 諸事逢之總趁情」
      .map(p => ({ p, dir: DIR8[p], door: QM_DOOR[door[p]] }));
    const res = {
      yang, juNum, yuan: ['상원', '중원', '하원'][yuan], term: t.name, method: zr ? 'zhirun' : 'chaibu', zr, realTerm: moment.term24.name,
      zhifu: `${QM_STAR[zhifuStar === 5 ? 2 : zhifuStar]}(${QM_STAR_H[zhifuStar === 5 ? 2 : zhifuStar]})`,
      zhishi: `${QM_DOOR[zhishiDoorPalace]}(${QM_DOOR_H[zhishiDoorPalace]})`,
      xun: `甲${['子', '戌', '申', '午', '辰', '寅'][xunIdx]}순(${SH[yi]})`,
      palaces, myPalace, goodDirs, starShift: shift, doorShift: dshift, yi, dStemUse, zhifuPalace: tr,
      QM_STAR, QM_STAR_H, QM_STAR_GRADE, QM_DOOR, QM_DOOR_H, QM_DOOR_MEAN, QM_DOOR_GOOD, QM_GOD_MEAN, DIR8
    };
    Object.assign(res, qimenPatterns(res, moment));
    return res;
  }

  // ================= 기문 격국 — 「煙波釣叟歌」(『欽定協紀辨方書』 卷35 수록) =================
  // 원문에 성립 조건이 적힌 격만 셉니다. 「甲」은 같은 권 「戊同甲子」에 따라 戊로 봅니다.
  const QM_EL9 = { 1: 4, 2: 2, 3: 0, 4: 0, 5: 2, 6: 3, 7: 3, 8: 2, 9: 1 };   // 궁·별·문의 오행(본궁 기준) 木0 火1 土2 金3 水4
  const QM_OPP = { 1: 9, 9: 1, 8: 2, 2: 8, 3: 7, 7: 3, 4: 6, 6: 4 };
  const stEl = (st) => Math.floor(st / 2);
  function qimenPatterns(q, moment) {
    const P = q.palaces, out = [];
    const add = (n, h, p, good, src) => out.push({ n, h, p, good, src });
    const earthOf = (p) => p === 2 ? [P[2].earth, P[5].earth] : [P[p].earth];   // 중5궁 지반간은 곤2궁에 기궁
    const pairs = [];
    RING.forEach(p => P[p].heaven.forEach(h => earthOf(p).forEach(e => pairs.push({ p, h, e }))));
    const on = (h, e) => [...new Set(pairs.filter(x => x.h === h && x.e === e).map(x => x.p))];
    const each = (h, e, n, hz, good, src) => on(h, e).forEach(p => add(n, hz, p, good, src));
    const heavenAt = (st, p) => P[p].heaven.includes(st);
    // 복음·반음
    const SR = '就中伏吟爲最凶 天蓬加著地天蓬 天蓬若到天英上 須知即是反吟宮';
    const DR = '八門返復皆如此 生在生門死在死 縱令吉宿得奇門 萬事皆凶不堪使';
    if (q.starShift === 0) add('구성 복음', '九星伏吟', null, -1, SR);
    if (q.starShift === 4) add('구성 반음', '九星反吟', null, -1, SR);
    if (q.doorShift === 0) add('팔문 복음', '八門伏吟', null, -1, DR);
    if (q.doorShift === 4) add('팔문 반음', '八門反吟', null, -1, DR);
    // 육의격형: 甲子(戊)→東 震3, 甲戌(己)→未 坤2, 甲申(庚)→寅 艮8, 甲寅(癸)→巳 巽4, 甲辰(壬)→辰 巽4, 甲午(辛)→午 離9
    const XING = { 4: 3, 5: 2, 6: 8, 9: 4, 8: 4, 7: 9 };
    //  『奇門寶鑑御定』 「甲子戊儀加三宮…爲擊刑」은 어느 의든(넓은 해석), 『奇門遁甲統宗』 「甲子值符三」은 직부의 의만(좁은 해석) 셈.
    Object.keys(XING).forEach(st => { if (heavenAt(+st, XING[st])) add('육의격형', `六儀擊刑(${SH[st]}${+st === q.yi ? '·직부의 儀' : ''})`, XING[st], -1, '六儀擊刑何太凶 甲子直符愁向東 戌刑在未申刑虎 寅巳辰辰午刑午' + (+st === q.yi ? ' — 직부의 儀라 『統宗』 「甲子值符三」의 좁은 해석으로도 성립' : ' — 『寶鑑』 「甲子戊儀加三宮」의 넓은 해석(『統宗』은 직부의 儀만 셈)')); });
    // 삼기입묘: 丙丁 → 戌(乾6), 乙 → 坤2
    if (heavenAt(2, 6)) add('삼기입묘', '三奇入墓(丙)', 6, -1, '三奇入墓好詳之… 丙丁屬火火墓戌 此時諸事不須爲');
    if (heavenAt(3, 6)) add('삼기입묘', '三奇入墓(丁)', 6, -1, '三奇入墓好詳之… 丙丁屬火火墓戌 此時諸事不須爲');
    if (heavenAt(1, 2)) add('삼기입묘', '三奇入墓(乙)', 2, -1, '更兼六乙來臨二');
    if (heavenAt(3, 8)) add('삼기입묘(이설)', '三奇入墓(丁·艮宮)', 8, 0, '『奇門遁甲統宗』 奇門四十格 「丁奇艮宮」·『奇門旨歸』 「丁奇臨艮」 — 「釣叟歌」와 『奇門寶鑑御定』은 丁을 六宮(戌)에 둠');
    // 시간입묘
    const h60 = idx60(moment.hour.stem, moment.hour.branch);
    if ([idx60(4, 4), idx60(5, 7), idx60(7, 1)].includes(h60)) add('시간입묘(이설)', `時干入墓(${SH[moment.hour.stem]}${'子丑寅卯辰巳午未申酉戌亥'[moment.hour.branch]}시·『寶鑑』)`, null, 0, '『奇門寶鑑御定』 「凡戊辰、壬辰、己未、癸未、辛丑五時 爲時干入墓…旧本有戊[戌]、丙戌、丁[丑]…今改正之」 — 「釣叟歌」 목록에는 없는 시');
    if ([idx60(4, 10), idx60(8, 4), idx60(2, 10), idx60(9, 7), idx60(3, 1)].includes(h60)) add('시간입묘', `時干入墓(${SH[moment.hour.stem]}${'子丑寅卯辰巳午未申酉戌亥'[moment.hour.branch]}시)`, null, -1, '又有時干入墓宮 課中時下忌相逢 戊戌壬辰兼丙戌 癸未丁丑亦同凶' + ([idx60(4, 10), idx60(2, 10), idx60(3, 1)].includes(h60) ? ' — 『奇門寶鑑御定』 개정본은 이 시를 목록에서 뺌' : ''));
    // 오불우시: 시간이 일간을 극하고 음양이 같음(甲日 庚時)
    const hs = moment.hour.stem, ds = moment.day.stem;
    if (rel(stEl(hs), stEl(ds)) === 2 && hs % 2 === ds % 2) add('오불우시', `五不遇時(${SH[ds]}일 ${SH[hs]}시)`, null, -1, '五不遇時龍不精 號爲日月損光明 時干來剋日干上 甲日須知時忌庚');
    // 삼기득사: 乙逢犬(甲戌己)馬(甲午辛), 丙鼠(甲子戊)猴(甲申庚), 丁龍(甲辰壬)虎(甲寅癸)
    const DESHI = '三奇得使誠堪取 六甲遇之非小補 乙逢犬馬丙鼠猴 六丁玉女騎龍虎';
    [[1, 5], [1, 7], [2, 4], [2, 6], [3, 8], [3, 9]].forEach(([h, e]) => each(h, e, '삼기득사', `三奇得使(${SH[h]}加${SH[e]})`, 1, DESHI));
    // 기문 상합, 삼반
    RING.forEach(p => {
      const x = P[p], qi = x.heaven.filter(h => h >= 1 && h <= 3);
      if (!qi.length || QM_DOOR_GOOD[x.door] < 2) return;
      if (x.god === '태음') add('기·문·태음 삼반', `奇門太陰(${qi.map(h => SH[h]).join('')}·${QM_DOOR_H[x.door]}門)`, p, 1, '奇與門兮共太陰 三般難得總加臨 若還得二亦爲吉 舉措行藏必遂心');
      else add('기문상합', `奇門相合(${qi.map(h => SH[h]).join('')}·${QM_DOOR_H[x.door]}門)`, p, 1, '吉門偶爾合三奇 值此經云百事宜');
    });
    // 삼둔
    RING.forEach(p => {
      const x = P[p], e = earthOf(p);
      if (x.door === 8 && x.heaven.includes(2) && e.includes(3)) add('천둔', '天遁', p, 1, '生門六丙合六丁 此爲天遁甚分明');
      if (x.door === 6 && x.heaven.includes(1) && e.includes(5)) add('지둔', '地遁', p, 1, '開門六乙合六己 地遁如斯而已矣');
      if (x.door === 1 && x.heaven.includes(3) && x.god === '태음') add('인둔', '人遁', p, 1, '休門六丁共太陰 欲求人遁無過此');
    });
    // 庚·丙
    each(6, 2, '태백입형', '太白入熒(庚加丙)', -1, '六庚加丙白入熒… 白入熒兮賊即來');
    each(2, 6, '형입태백', '熒入太白(丙加庚)', 0, '六丙加庚熒入白… 熒入白兮賊須滅');
    if (q.yi !== 2) { each(2, q.yi, '패(勃)', `勃(丙加直符 ${SH[q.yi]})`, -1, '丙爲勃兮庚爲格 格則不通勃亂逆 丙加天乙爲直符'); each(q.yi, 2, '비패(飛勃)', `飛勃(直符 ${SH[q.yi]}加丙)`, -1, '天乙加丙爲飛勃'); }
    if (q.dStemUse !== 6) { each(6, q.dStemUse, '복간격', `伏干格(庚加日干 ${SH[q.dStemUse]})`, -1, '庚加日干爲伏干'); each(q.dStemUse, 6, '비간격', `飛干格(日干 ${SH[q.dStemUse]}加庚)`, -1, '日干加庚飛干格'); }
    if (q.yi !== 6) { each(6, q.yi, '천을복궁', `天乙伏宮(庚加直符 ${SH[q.yi]})`, -1, '庚加直符天乙伏'); each(q.yi, 6, '천을비궁', `天乙飛宮(直符 ${SH[q.yi]}加庚)`, -1, '直符加庚天乙飛'); }
    each(6, 9, '대격', '大格(庚加癸)', -1, '庚加癸兮爲大格');
    each(6, 5, '형격', '刑格(庚加己)', -1, '加己爲刑格不宜');
    each(6, 8, '상격', '上格(庚加壬)', -1, '庚加壬時爲上格');
    [1, 2, 3].forEach(k => each(6, k, '기격', `奇格(庚加${SH[k]})`, -1, '更有一般奇格者 六庚謹勿加三奇 此時若也行兵去 匹馬隻輪無返期'));
    each(9, 3, '등사요교', '螣蛇夭矯(癸加丁)', -1, '六癸加丁蛇夭矯… 請觀四者是凶神 百事逢之莫措手');
    each(3, 9, '주작투강', '朱雀投江(丁加癸)', -1, '六丁加癸雀投江');
    each(1, 7, '청룡도주', '青龍逃走(乙加辛)', -1, '六乙加辛龍逃走');
    each(7, 1, '백호창광', '白虎猖狂(辛加乙)', -1, '六辛加乙虎猖狂');
    each(2, 4, '비조질혈', '鳥跌穴(丙加甲·戊)', 1, '丙加甲兮鳥跌穴… 只此二者是吉神 爲事如意十八九');
    each(4, 2, '청룡회수', '龍回首(甲·戊加丙)', 1, '甲加丙兮龍回首');
    // 문박: 문의 오행이 궁을 극함
    RING.forEach(p => { if (rel(QM_EL9[P[p].door], QM_EL9[p]) === 2) add('문박', `門迫(${QM_DOOR_H[P[p].door]}門→${QM_PALACE_NAME[p].slice(0, 2)})`, p, 0, '宮制其門不爲迫 門制其宮是迫推'); });
    // 구성 왕상: 「與我同行即爲相 我生之月誠爲旺 廢於父母休於財 囚於鬼兮眞不旺」
    const mEl = brEl(moment.month.branch);
    const starWang = {};
    RING.forEach(p => { const st = P[p].star, r = rel(QM_EL9[st], mEl); starWang[p] = ['相', '旺', '休', '囚', '廢'][r]; });
    // 격충(擊衝)·주객
    const ji = QM_OPP[q.zhifuPalace];
    const yangHour = hs <= 4;
    const info = {
      ji: { from: q.zhifuPalace, to: ji, src: '天乙之神所在宮 大將宜居擊對衝' },
      host: { yangHour, src: '甲乙丙丁戊陽時… 若見三奇在五陽 偏宜爲客自高強 忽然逢著五陰位 又宜爲主好裁詳' }
    };
    return { patterns: out, starWang, info, QM_EL9 };
  }

  // ================= 조후(調候) — 『窮通寶鑑』 =================
  // 일간(甲..癸) × 월지(寅=正月..丑=十二月)의 조후 용신 [먼저 쓸 글자, 다음 글자].
  // 각 칸은 『窮通寶鑑』(殆知閣本) 해당 「X月Y干」 조항, 조항이 없는 달은 같은 계절 총론(三春·三夏·三秋·三冬)의 첫 취용을 옮김.
  //  예) 正月甲木 「得丙癸逢 富貴雙全」, 三月甲木 「先取庚金 次用壬水」, 正月丙火 「取壬爲尊 庚金佐之」, 十一二月戊土 「丙火爲尊 甲木爲佐」.
  const JOHU_TABLE = {
    0: ['丙癸', '庚戊', '庚壬', '癸丁', '癸丁', '丁庚', '丁庚', '丁丙', '丁壬', '庚丁', '丁庚', '庚丁'],
    1: ['丙癸', '丙癸', '癸丙', '癸辛', '癸丙', '癸丙', '丙癸', '丙癸', '癸辛', '丙戊', '丙', '丙'],
    2: ['壬庚', '壬己', '壬甲', '壬庚', '壬庚', '壬庚', '壬戊', '壬癸', '甲壬', '甲戊', '壬戊', '壬甲'],
    3: ['庚甲', '庚甲', '甲庚', '甲庚', '壬庚', '甲壬', '甲庚', '甲庚', '甲庚', '甲庚', '甲庚', '甲庚'],
    4: ['丙甲', '丙甲', '甲丙', '甲丙', '壬甲', '癸丙', '丙癸', '丙癸', '甲癸', '甲丙', '丙甲', '丙甲'],
    5: ['丙', '甲癸', '丙癸', '癸丙', '癸丙', '癸丙', '癸丙', '癸丙', '癸丙', '丙甲', '丙甲', '丙甲'],
    6: ['丙甲', '丁甲', '甲丁', '壬', '壬癸', '丁甲', '丁甲', '丁甲', '甲壬', '丁丙', '丁甲', '丙丁'],
    7: ['己壬', '壬甲', '壬甲', '壬甲', '己壬', '壬庚', '壬甲', '壬', '壬甲', '壬丙', '丙壬', '丙壬'],
    8: ['庚丙', '戊辛', '甲庚', '壬辛', '癸庚', '辛甲', '戊丁', '甲', '甲丙', '戊丙', '戊丙', '丙甲'],
    9: ['辛丙', '庚辛', '丙辛', '辛庚', '庚辛', '庚辛', '丁甲', '辛丙', '辛甲', '庚辛', '丙辛', '丙丁']
  };
  const MONTH_NAME = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
  // 원국 천간·지장간에서 조후 글자가 있는지 본다. 투간(天干에 드러남)이 장간(支藏)보다 우선.
  function johu(bazi, timeKnown) {
    const STEMS = '甲乙丙丁戊己庚辛壬癸';
    const ds = bazi.day.stem, mb = bazi.month.branch;
    const mi = mod(mb - 2, 12);
    const need = JOHU_TABLE[ds][mi].split('');
    const pillars = [bazi.year, bazi.month, bazi.day].concat(timeKnown ? [bazi.hour] : []);
    const shown = pillars.filter((p, i) => i !== 2).map(p => STEMS[p.stem]);
    const hidden = pillars.flatMap(p => ZANG[p.branch].map(x => STEMS[x]));
    const found = need.map(c => ({ c, el: '목화토금수'[Math.floor(STEMS.indexOf(c) / 2)], tou: shown.includes(c), zang: hidden.includes(c) }));
    return { month: MONTH_NAME[mi], dayStem: STEMS[ds], need, found, cite: `『窮通寶鑑』 ${MONTH_NAME[mi]}${STEMS[ds]}` };
  }

  // ================= 태을신수 세계(歲計) — 『太乙金鏡式經』(唐 王希明) 卷1 =================
  // 「自上元混沌甲子之歲至今大唐開元十二年甲子歲 積得一百九十三萬七千二百八十一筭」 → 724년 = 1,937,281.
  // 太乙: 積年을 周紀法 360, 元法 72, 太乙小周法 24로 차례로 나눈 나머지를 3으로 나눠 궁수(一宮부터 順行, 中五 제외)와 입궁 연수를 얻음.
  // 天目(文昌): 360·72·天目周法 18로 나눈 나머지를 武德부터 十六神 順行, 陰德·大武는 두 번 셈.
  // 計神: 60으로 나눈 나머지를 寅부터 十二辰 右行(逆行). 太歲: 60으로 나눈 나머지를 甲子부터.
  // 검증: 원문 「六紀」 표(一紀 太乙一宮·武德, 二紀 六宮·地主, 三紀 一宮·大炅 …, 紀首마다 計神 寅)와 공식 결과가 일치.
  const TY_GODS = ['지주(地主)', '양덕(陽德)', '화덕(和德)', '여신(呂申)', '고총(高叢)', '태양(太陽)', '대경(大炅)', '대신(大神)', '대위(大威)', '천도(天道)', '대무(大武)', '무덕(武德)', '태족(太蔟)', '음주(陰主)', '음덕(陰德)', '대의(大義)'];
  const TY_GOD_POS = ['子', '丑', '艮', '寅', '卯', '辰', '巽', '巳', '午', '未', '坤', '申', '酉', '戌', '乾', '亥'];
  const TY_PALACE = [1, 2, 3, 4, 6, 7, 8, 9];
  // 태을 九宮은 낙서와 달리 「乾巽爲一九」(四庫提要)로 한 자리 비켜 있음: 1乾 2離 3艮 4震 (5中) 6兌 7坤 8坎 9巽.
  //  확인: 卷1 運式 예 「太乙在九宮 大義爲天目 後大義一筭 地主八筭 和德三 高叢四 計得十六」(子=8·艮=3·卯=4, 九宮=巽), 卷7 「太乙在一宮屬金 客大將四屬木」.
  const TY_PALACE_NAME = { 1: '1궁(乾·북서)', 2: '2궁(離·남)', 3: '3궁(艮·북동)', 4: '4궁(震·동)', 5: '중5궁', 6: '6궁(兌·서)', 7: '7궁(坤·남서)', 8: '8궁(坎·북)', 9: '9궁(巽·남동)' };
  const TY_POS_PAL = { 0: 8, 2: 3, 4: 4, 6: 9, 8: 2, 10: 7, 12: 6, 14: 1 };   // 16신 자리 → 宮數 (나머지는 間神)
  const TY_BR16 = { 子: 0, 丑: 1, 寅: 3, 卯: 4, 辰: 5, 巳: 7, 午: 8, 未: 9, 申: 11, 酉: 12, 戌: 13, 亥: 15 };
  // 『太乙金鏡式經』 卷2 推太乙運式法: 「各視天目所在宮而行筭 若天目在正宮則按本數 若天目間神則加一數而行筭 至太乙宮止」
  //  (목이 태을궁에 있으면 그 궁의 수 — 卷2 陽局 立成表), 「若得十置一 若得二十四棄二十置四」(大將), 參將 = 大將×3의 끝자리.
  function tySuan(start, ty) {
    if (TY_POS_PAL[start] === ty) return ty;
    let s = 0, i = start;
    for (let n = 0; n < 16; n++) { const p = TY_POS_PAL[i]; if (p === ty && n) break; if (p) s += p; else if (!n) s += 1; i = (i + 1) % 16; }
    return s;
  }
  const tyGeneral = (sn) => { const big = sn % 10 || Math.floor(sn / 10) % 10 || 5; return { big, small: (big * 3) % 10 || 5 }; };
  const TY_YEAR_DUTY = ['치천(治天) — 해·달·별의 운행을 다스림', '치지(治地) — 사철 기운과 바람·비를 고름', '치인(治人) — 군신·부자·장유의 질서를 바로잡음'];
  // 태을 歲計의 해 경계: 『太乙金鏡式經』 卷1 「所求年天正十一月經朔」·六紀 「十一月建甲子」 → 한 해는 음력 11월 초하루에 시작.
  // 앱은 실제 삭(定朔) 기준 음력을 쓰므로 經朔(평균 삭)과 하루 안팎 차이가 날 수 있다.
  function taiyiYearOf(dateStr) {
    const [y, m, d] = String(dateStr || '').split('-').map(Number);
    const now = new Date();
    const sy = y || now.getFullYear(), sm = y ? m : now.getMonth() + 1, sd = y ? d : now.getDate();
    const L = SE.solarToLunar(sy, sm, sd);
    if (!L) return { year: sy, start: null };
    const year = L.m >= 11 ? L.y + 1 : L.y;
    const st = SE.lunarToSolar(year - 1, 11, 1, false);
    return { year, start: st ? `${st.y}-${String(st.m).padStart(2, '0')}-${String(st.d).padStart(2, '0')}` : null };
  }
  // 태을 월계(月計): 『太乙金鏡式經』 卷1 「推六紀月建法」 — 甲子·甲午 所求年의 天正 十一月(甲子月)이 一紀 첫 달(太乙 1궁·天目 武德),
  //  「三十年有三百六十個月」 「若有閏月 只以逐月節氣時刻」 → 달은 절기 달(子月=大雪 절입부터)로 세고 윤달은 세지 않는다.
  //  「置積月以周紀法三百六十去之 不盡以元法七十二去之 又不盡以太乙小周法二十四去之…」 — 세계와 같은 산법.
  function taiyiCore(acc) {
    const r360 = mod(acc, 360), r72 = mod(r360, 72);
    const p24 = mod(r72, 24) || 24;
    const palace = TY_PALACE[Math.floor((p24 - 1) / 3)], inN = (p24 - 1) % 3 + 1;
    const seq = []; for (let k = 0; k < 16; k++) { const g = (11 + k) % 16; seq.push(g); if (g === 14 || g === 10) seq.push(g); }
    const p18 = mod(r72, 18) || 18, tianmu = seq[p18 - 1];
    const p60 = mod(acc, 60) || 60;
    const jishen = BH[mod(2 - (p60 - 1), 12)];
    // 始擊(客目·上目): 卷2 「以計神加和德宮 求文昌所臨宮」 → 計神을 和德(艮)에 얹었을 때 文昌(天目) 자리에 오는 신
    const shiji = mod(tianmu + 2 - TY_BR16[jishen], 16);
    const zs = tySuan(tianmu, palace), ks = tySuan(shiji, palace);
    const zg = tyGeneral(zs), kg = tyGeneral(ks);
    const palOf = (i) => TY_POS_PAL[i] || 0;
    // 卷3 掩·囚·關·格·對 (前後 방향이 필요한 擊·迫은 생략)
    const flags = [];
    if (palOf(shiji) === palace) flags.push(['掩', '시격이 태을궁에 임함 — 「始擊將臨太乙宮謂之掩」']);
    const qiu = [['문창', palOf(tianmu)], ['주대장', zg.big], ['주참장', zg.small], ['객대장', kg.big], ['객참장', kg.small]].filter(x => x[1] === palace).map(x => x[0]);
    if (qiu.length) flags.push(['囚', `${qiu.join('·')}이 태을과 같은 궁 — 「文昌將幷主客大小四將俱與太乙同宮總名曰囚」`]);
    if (zg.big === kg.big || zg.small === kg.small) flags.push(['關', '주·객 장수가 같은 궁 — 「主客大小將同宮數齊皆爲關」']);
    const opp = 10 - palace;
    const ge = [['객목', palOf(shiji)], ['객대장', kg.big], ['객참장', kg.small]].filter(x => x[1] === opp).map(x => x[0]);
    if (ge.length) flags.push(['格', `${ge.join('·')}이 태을의 맞은편 궁 — 「客目大小將與太乙對宮爲格」`]);
    if (palOf(tianmu) === opp) flags.push(['對', '문창이 태을과 마주 봄 — 「下目文昌將與太乙沖而相當者爲對」']);
    return {
      palace, palaceName: TY_PALACE_NAME[palace], inN, tianmu: TY_GODS[tianmu], tianmuPos: TY_GOD_POS[tianmu], jishen,
      shiji: TY_GODS[shiji], shijiPos: TY_GOD_POS[shiji], zhuSuan: zs, keSuan: ks, zhuGen: zg, keGen: kg, flags, ju: r72 || 72
    };
  }
  function taiyiMonth(dateStr) {
    const [y, m, d] = String(dateStr || '').split('-').map(Number);
    const now = new Date();
    const P = SE.pillarsForDate(y || now.getFullYear(), y ? m : now.getMonth() + 1, y ? d : now.getDate());
    const mb = P.month.branch;
    const sui = mb <= 1 ? P.baziYear + 1 : P.baziYear;            // 子·丑월은 다음 所求年의 첫 두 달
    const n = mod(sui - 1984, 30) * 12 + mod(mb, 12) + 1;          // 1984 = 甲子
    return { sui, monthGz: gz(P.month.stem, mb), n, ji: Math.floor((n - 1) / 60) + 1, ...taiyiCore(n) };
  }
  function taiyi(year, start) {
    const acc = 1937281 + (year - 724);
    const r360 = mod(acc, 360), r72 = mod(r360, 72);
    const p24 = mod(r72, 24) || 24;
    const palace = TY_PALACE[Math.floor((p24 - 1) / 3)], inYear = (p24 - 1) % 3 + 1;
    // 天目 18칸: 武德부터 順行, 陰德·大武 두 번
    const seq = []; for (let k = 0; k < 16; k++) { const g = (11 + k) % 16; seq.push(g); if (g === 14 || g === 10) seq.push(g); }
    const p18 = mod(r72, 18) || 18;
    const tianmu = seq[p18 - 1];
    const p60 = mod(acc, 60) || 60;
    const jishen = mod(2 - (p60 - 1), 12);
    const sui = p60 - 1;
    const ji = Math.floor(r360 / 60) + 1, inJi = r360 % 60 || 60;
    return {
      ...taiyiCore(acc),
      year, start, acc, ji, palace, palaceName: TY_PALACE_NAME[palace], inYear, duty: TY_YEAR_DUTY[inYear - 1],
      tianmu: TY_GODS[tianmu], tianmuPos: TY_GOD_POS[tianmu], jishen: BH[jishen], sui: gz(sui % 10, sui % 12),
      detail: `積年 ${acc.toLocaleString()} → ÷360 나머지 ${r360} → ÷72 나머지 ${r72} → 太乙 ÷24 나머지 ${p24 % 24} (${p24}번째: ${TY_PALACE.indexOf(palace) + 1}번째 궁, 입궁 ${inYear}년째) · 天目 ÷18 나머지 ${p18 % 18} · 計神·太歲 ÷60 나머지 ${p60 % 60}`
    };
  }

  // ================= 신살(神煞)·귀인 =================
  // 12신살: 삼합(三合)의 12운성 자리. 생년지(年支) 기준이 원전 용법(「申子辰人…」), 일지 기준은 현대 한국 관행.
  //  원전 확인(『三命通會』): 劫煞=絶(卷3 論劫煞亡神 「劫在五行絶處」)·災煞=將星의 충(卷3 論灾煞 「冲破將星」)·年煞=咸池(卷2 論咸池 「沐浴之宮」)
  //   ·亡神=臨官(「亡在五行臨官」)·將星=三合 中位·華蓋=三合 庫(卷2 論將星華蓋)·驛馬(卷3 論驛馬)·六害 자리=六厄(卷3 論六厄 「常居馬前一辰」, 死位).
  //  天煞·地煞·月煞·攀鞍은 이 배열의 이름일 뿐 『三命通會』에서 정의를 찾지 못함(같은 책의 「月煞」은 月支 기준 丑戌未辰으로 다름).
  const SS12 = ['겁살', '재살', '천살', '지살', '연살', '월살', '망신', '장성', '반안', '역마', '육해', '화개'];
  const SS12_H = ['劫煞', '災煞', '天煞', '地煞', '年煞(咸池)', '月煞', '亡神', '將星', '攀鞍', '驛馬', '六害(六厄)', '華蓋'];
  const SS12_SRC = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];   // 『星學大成』 卷二 「定驛馬十二位」에 열두 이름이 모두 같은 배열로 실려 있음
  const ss12Of = (base, b) => { const W = [0, 9, 6, 3][base % 4]; return mod(b - (W + 5), 12); };
  const LU10 = [2, 3, 5, 6, 5, 6, 8, 9, 11, 0];   // 十干祿 (『三命通會』 卷3 論十干祿)
  // 月支(子…亥)별 天德 (卷3 論天月德·大統曆): 子巽(巳)·丑庚·寅丁·卯坤(申)·辰壬·巳辛·午乾(亥)·未甲·申癸·酉艮(寅)·戌丙·亥乙
  const TIANDE_KIND = ['b', 's', 's', 'b', 's', 's', 'b', 's', 's', 'b', 's', 's'];
  const TIANDE_VAL = [5, 6, 3, 8, 8, 7, 11, 0, 9, 2, 2, 1]; // 위 표의 값(干이면 天干 번호, 支면 地支 번호)
  function shinsal(bazi, timeKnown) {
    const P = [['시', bazi.hour], ['일', bazi.day], ['월', bazi.month], ['년', bazi.year]].filter(([k]) => timeKnown || k !== '시');
    const ds = bazi.day.stem, mb = bazi.month.branch;
    const yuede = [8, 6, 2, 0][mb % 4];                 // 月德(卷3 論天月德): 申子辰月 壬·巳酉丑月 庚·寅午戌月 丙·亥卯未月 甲
    // 文昌: 『欽定協紀辨方書』 「文昌星即食神祿也」 (일간의 식신이 녹을 얻는 지지). 『三命通會』 文昌貴 노래는 판본이 깨져(「甲乙蛇口」) 쓰지 않음.
    const tdKind = TIANDE_KIND[mb], tdVal = TIANDE_VAL[mb];
    const out = P.map(([k, p]) => {
      const tags = [];
      if (GUIREN.day[ds] === p.branch || GUIREN.night[ds] === p.branch) tags.push({ n: '천을귀인', h: '天乙貴人', good: true });
      if (LU10[mod(ds + 2, 10)] === p.branch) tags.push({ n: '문창귀인', h: '文昌', good: true });
      if (k !== '월' && (tdKind === 's' ? p.stem === tdVal : p.branch === tdVal)) tags.push({ n: '천덕귀인', h: '天德', good: true });
      if (k !== '월' && p.stem === yuede) tags.push({ n: '월덕귀인', h: '月德', good: true });
      if (mod(LU10[ds] + 2, 12) === p.branch) tags.push({ n: '금여', h: '金輿', good: true });
      if (ds % 2 === 0 && mod(LU10[ds] + 1, 12) === p.branch) tags.push({ n: '양인', h: '羊刃', good: false });
      if (bazi.gongmang.includes(p.branch) && k !== '일') tags.push({ n: '공망', h: '空亡', good: false });
      const sy = ss12Of(bazi.year.branch, p.branch), sd = ss12Of(bazi.day.branch, p.branch);
      return { k, branch: p.branch, ssYear: { i: sy, n: SS12[sy], h: SS12_H[sy], src: !!SS12_SRC[sy] }, ssDay: { i: sd, n: SS12[sd], h: SS12_H[sd], src: !!SS12_SRC[sd] }, tags };
    });
    return { pillars: out, SS12, SS12_H, SS12_SRC };
  }

  // ================= 그 밖의 신살 (원전 정의가 있는 것 / 현대 통행) =================
  // 기준: 『三命通會』(권2·3·「總論諸神煞」) ·『淵海子平』. 원전이 없는 현대 한국 통행 신살은 src:'' 로 따로 표시.
  const GZ = (s2, b2) => SH[s2] + BH[b2];
  const LU10B = [2, 3, 5, 6, 5, 6, 8, 9, 11, 0];
  function shinsalExtra(bazi, timeKnown, gender) {
    const P = [['년', bazi.year], ['월', bazi.month], ['일', bazi.day]]; if (timeKnown) P.push(['시', bazi.hour]);
    const out = [];
    const add = (n, h, where, src, quote, good) => out.push({ n, h, where, src, quote, good: !!good });
    const day = bazi.day, dgz = GZ(day.stem, day.branch), yb = bazi.year.branch, ys = bazi.year.stem;
    const others = (k) => P.filter(p => p[0] !== k);
    // 魁罡 (『淵海子平』 論魁罡 「夫魁罡者有四 壬辰庚戌戊戌庚辰日是也」)
    if (['壬辰', '庚戌', '戊戌', '庚辰'].includes(dgz)) add('괴강', '魁罡', '일주', '淵海子平 論魁罡', '夫魁罡者有四 壬辰、庚戌、戊戌、庚辰日是也');
    // 金神 (『淵海子平』 論金神 「止有三時 癸酉己巳乙丑」)
    if (timeKnown && ['癸酉', '己巳', '乙丑'].includes(GZ(bazi.hour.stem, bazi.hour.branch))) add('금신', '金神', '시주', '淵海子平 論金神', '夫金神者 止有三時 癸酉、己巳、乙丑');
    // 十惡大敗: 「六甲旬中十個日 值祿入空亡」 — 규칙으로 계산(원문 목록의 乙丑은 규칙상 己丑)
    { const x = mod(day.branch - day.stem, 12); if ([(x + 10) % 12, (x + 11) % 12].includes(LU10B[day.stem])) add('십악대패', '十惡大敗', '일주', '三命通會 論十惡大敗', '六甲旬中十個日 值祿入空亡… 命中犯者 當以日上見之爲是'); }
    // 孤鸞寡鵲 / 陰陽差錯 / 八專 / 九丑 (卷3 總論諸神煞 일주)
    if (['乙巳', '丁巳', '辛亥', '戊申', '甲寅', '丙午', '戊午', '壬子'].includes(dgz)) add('고란과곡', '孤鸞寡鵲', '일주', '三命通會 總論諸神煞', '乃乙巳、丁巳、辛亥、戊申、甲寅，又丙午、戊午、壬子等日');
    const YYCC = ['丙子', '丁丑', '戊寅', '辛卯', '壬辰', '癸巳', '丙午', '丁未', '戊申', '辛酉', '壬戌', '癸亥'];
    const yy = P.filter(p => p[0] !== '년' && YYCC.includes(GZ(p[1].stem, p[1].branch))).map(p => p[0]);
    if (yy.length) add('음양차착', '陰陽差錯', yy.join('·') + '주', '三命通會 總論諸神煞', '月日時兩重或三重犯之極重 只日家犯之尤重');
    if (['甲寅', '乙卯', '己未', '丁未', '庚申', '辛酉', '戊戌', '癸丑'].includes(dgz)) add('팔전', '八專', '일주', '三命通會 總論諸神煞', '八專乃甲寅、乙卯、己未、丁未、庚申、辛酉、戊戌、癸丑');
    if (['壬子', '壬午', '戊子', '戊午', '己酉', '己卯', '乙卯', '辛酉', '辛卯'].includes(dgz)) add('구추', '九丑', '일주', '三命通會 總論諸神煞', '九丑乃壬子、壬午、戊子、戊午、己酉、己卯、乙卯、辛酉、辛卯');
    // 紅艷: 일간 기준 (이 판본 「甲乙逢午、丙寅、丁未、戊子、己辰、庚戌、辛酉、壬巳、癸申」)
    { const H = [6, 6, 2, 7, 0, 4, 10, 9, 5, 8][day.stem]; const w = P.filter(p => p[1].branch === H).map(p => p[0]); if (w.length) add('홍염', '紅艷', w.join('·') + '지', '三命通會 總論諸神煞', '甲乙逢午、丙寅、丁未、戊子、己辰、庚戌、辛酉、壬巳、癸申 爲紅艷煞'); }
    // 天赦: 「春戊寅 夏甲午 秋戊申 冬甲子」 (계절 = 월지)
    { const season = Math.floor(mod(bazi.month.branch - 2, 12) / 3); if (dgz === ['戊寅', '甲午', '戊申', '甲子'][season]) add('천사', '天赦', '일주', '三命通會', '有天赦日 春戊寅 夏甲午 秋戊申 冬甲子', true); }
    // 孤辰寡宿: 생년지 方合 앞뒤 (「亥子丑…進前一辰見寅爲孤 退後一辰見戌爲寡」)
    { const g = Math.floor(mod(yb + 1, 12) / 3); const gu = [2, 5, 8, 11][g], gua = [10, 1, 4, 7][g];
      const w1 = others('년').filter(p => p[1].branch === gu).map(p => p[0]), w2 = others('년').filter(p => p[1].branch === gua).map(p => p[0]);
      if (w1.length) add('고진', '孤辰', w1.join('·') + '지', '三命通會 論孤辰寡宿', '亥子丑逐方三位 進前一辰見寅爲孤');
      if (w2.length) add('과숙', '寡宿', w2.join('·') + '지', '三命通會 論孤辰寡宿', '退後一辰見戌爲寡'); }
    // 元辰: 「陽男陰女 在冲前一位支辰 陰男陽女 在冲後一位支辰」 (생년 기준)
    { const yang = ys % 2 === 0, fwd = (yang && gender !== 'F') || (!yang && gender === 'F'); const yc = mod(yb + 6 + (fwd ? 1 : -1), 12);
      const w = others('년').filter(p => p[1].branch === yc).map(p => p[0]); if (w.length) add('원진(元辰)', '元辰', w.join('·') + '지', '三命通會 論元辰', '陽男陰女 在冲前一位支辰 陰男陽女 在冲後一位支辰… 常術《鼠忌羊頭歌》未分男女 不足凭也'); }
    // 勾絞: 「陽男陰女 命前三辰爲勾 命後三辰爲絞 陰男陽女 反之」
    { const yang = ys % 2 === 0, fwd = (yang && gender !== 'F') || (!yang && gender === 'F'); const gou = mod(yb + (fwd ? 3 : -3), 12), jiao = mod(yb + (fwd ? -3 : 3), 12);
      const w1 = others('년').filter(p => p[1].branch === gou).map(p => p[0]), w2 = others('년').filter(p => p[1].branch === jiao).map(p => p[0]);
      if (w1.length) add('구살', '勾', w1.join('·') + '지', '三命通會 論勾絞', '陽男陰女 命前三辰爲勾 命後三辰爲絞');
      if (w2.length) add('교살', '絞', w2.join('·') + '지', '三命通會 論勾絞', '陰男陽女 命前三辰爲絞 命後三辰爲勾'); }
    // 天羅地網: 「戌亥爲天羅 辰巳爲地網… 辰人得巳 巳人得辰… 戌人得亥 亥人得戌」 (생년지 기준)
    { const pair = { 4: 5, 5: 4, 10: 11, 11: 10 }[yb];
      if (pair !== undefined) { const w = others('년').filter(p => p[1].branch === pair).map(p => p[0]); if (w.length) add(yb >= 10 ? '천라' : '지망', yb >= 10 ? '天羅' : '地網', w.join('·') + '지', '三命通會 論天羅地網', '戌亥爲天羅 辰巳爲地網… 男怕天羅 女怕地網'); } }
    // 學堂·詞館 正位: 년주 납음 오행의 長生·臨官 자리이면서 납음이 같은 간지 (「金命見辛巳… 金命壬申」)
    { const el = nayin(ys, yb).slice(-1); const XT = { 金: '辛巳', 水: '甲申', 木: '己亥', 火: '丙寅', 土: '戊申' }[el], CG = { 金: '壬申', 水: '癸亥', 木: '庚寅', 火: '乙巳', 土: '丁亥' }[el];
      const w1 = others('년').filter(p => GZ(p[1].stem, p[1].branch) === XT).map(p => p[0]), w2 = others('년').filter(p => GZ(p[1].stem, p[1].branch) === CG).map(p => p[0]);
      if (w1.length) add('학당', '學堂', w1.join('·') + '주', '三命通會 論學堂詞館', `長生乃學堂之正位 如金命見辛巳 (본명 ${el}命 → ${XT})`, true);
      if (w2.length) add('사관', '詞館', w2.join('·') + '주', '三命通會 論學堂詞館', `臨官乃詞館正位 如金命壬申 (본명 ${el}命 → ${CG})`, true); }
    // 太極貴: 일간 기준 (甲乙 子午·丙丁 卯酉·庚辛 寅亥·壬癸 巳申·戊己 辰戌丑未) — 壬癸 구절 「先得□則生」 한 글자가 빠져 통행표(申)로 보충
    { const T = [[0, 6], [0, 6], [3, 9], [3, 9], [4, 10, 1, 7], [4, 10, 1, 7], [2, 11], [2, 11], [5, 8], [5, 8]][day.stem];
      const w = P.filter(p => T.includes(p[1].branch)).map(p => p[0]); if (w.length) add('태극귀인', '太極貴', w.join('·') + '지', '三命通會 論太極貴', '甲乙木先造乎子…後終乎午 丙丁…卯…酉 庚辛金得寅…見亥 戊己…辰戌丑未', true); }
    // 三奇: 천간이 연·월·일·시 순서로 乙丙丁 또는 甲戊庚 (「三奇要順布 不欲倒亂」)
    { const st = P.map(p => p[1].stem); for (let i = 0; i + 2 < st.length; i++) { const t = st.slice(i, i + 3).join(','); const nm = t === '1,2,3' ? '乙丙丁' : t === '0,4,6' ? '甲戊庚' : null; if (nm) add('삼기', `三奇(${nm})`, P.slice(i, i + 3).map(p => p[0]).join('·') + '간', '三命通會 論三奇', '三奇要順布 不欲倒亂 如乙丙丁、甲戊庚 天干年月日時順布爲吉', true); } }
    // 德秀: 월지 三合 기준 (「寅午戌月 丙丁爲德 戊癸爲秀…」) — 德과 秀가 함께 있을 때
    { const g = { 2: 0, 6: 0, 10: 0, 8: 1, 0: 1, 4: 1, 5: 2, 9: 2, 1: 2, 11: 3, 3: 3, 7: 3 }[bazi.month.branch];
      const DE = [[2, 3], [8, 9, 4, 5], [6, 7], [0, 1]][g], XIU = [[4, 9], [2, 7, 0, 5], [1, 6], [3, 8]][g]; const st = P.map(p => p[1].stem);
      if (st.some(x => DE.includes(x)) && st.some(x => XIU.includes(x))) add('덕수귀인', '德秀', '천간', '三命通會 論德秀', '寅午戌月丙丁爲德戊癸爲秀 申子辰月壬癸戊己爲德丙辛甲己爲秀 巳酉丑月庚辛爲德乙庚爲秀 亥卯未月甲乙爲德丁壬爲秀', true); }
    // 暗祿: 『星學大成』 卷二 論拱祿交祿暗祿 「暗祿者 甲生人逢亥 是亥能合寅 乙生人逢戌 是戌能合卯」 — 祿과 육합하는 지지 (기준 간은 원문에 없어 일간으로 봄)
    { const ab = mod(1 - LU10B[day.stem], 12); const w = P.filter(p => p[1].branch === ab).map(p => p[0]); if (w.length) add('암록', '暗祿', w.join('·') + '지', '星學大成 卷二 論拱祿交祿暗祿', '暗祿者甲生人逢亥 是亥能合寅 乙生人逢戌 是戌能合卯 … 入格才高作狀元', true); }
    // 拱祿: 같은 책 「戊辰生人見丙午 丙午生人見戊辰 丁巳生人見己未 己未生人見丁巳 前後相拱 只此四位是」 (년주와 다른 주)
    { const yg = GZ(ys, yb), mate = { 戊辰: '丙午', 丙午: '戊辰', 丁巳: '己未', 己未: '丁巳' }[yg]; if (mate) { const w = others('년').filter(p => GZ(p[1].stem, p[1].branch) === mate).map(p => p[0]); if (w.length) add('공록', '拱祿', w.join('·') + '주', '星學大成 卷二 論拱祿交祿暗祿', '戊辰生人見丙午 丙午生人見戊辰 丁巳生人見己未 己未生人見丁巳 前後相拱 只此四位是', true); } }
    // --- 현대 한국 통행 (원전 정의 없음) ---
    const adj = [['월', '일'], ['일', '시']].filter(([a, b]) => P.find(p => p[0] === a) && P.find(p => p[0] === b));
    const GM = ['0-9', '1-6', '2-7', '3-8', '4-11', '5-10'];
    adj.forEach(([a, b]) => { const A = P.find(p => p[0] === a)[1].branch, B = P.find(p => p[0] === b)[1].branch; if (GM.includes(`${Math.min(A, B)}-${Math.max(A, B)}`)) add('귀문관살', '鬼門關', `${a}·${b}지 ${BH[A]}${BH[B]}`, '', '子酉·丑午·寅未·卯申·辰亥·巳戌 (현대 통행 — 『三命通會』의 「鬼門」은 丑 자리만 가리킴)'); });
    const YJ = ['0-7', '1-6', '2-9', '3-8', '4-11', '5-10'];
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const A = P[i][1].branch, B = P[j][1].branch; if (YJ.includes(`${Math.min(A, B)}-${Math.max(A, B)}`)) add('원진(怨嗔) 통행표', '鼠忌羊頭', `${P[i][0]}·${P[j][0]}지 ${BH[A]}${BH[B]}`, '', '子未·丑午·寅酉·卯申·辰亥·巳戌 — 『三命通會』은 이 표를 「未分男女 不足凭也」라 함. 김만태(2013)는 충한 지지의 다음 자리(양지 순행·음지 역행)로 생기는 관계로 설명하고, 생년지보다 일지 원진의 영향이 크다고 봄'); }
    { // 삼재: 생년지 삼합의 다음 세 해 (申子辰→寅卯辰, 寅午戌→申酉戌, 巳酉丑→亥子丑, 亥卯未→巳午未)
      const sb = [2, 11, 8, 5][yb % 4], nowY = new Date().getFullYear(), yrB = (y) => mod(y - 4, 12);
      // 지금 들어 있는 삼재 첫 해, 없으면 다음 첫 해
      let first = null; for (let y = nowY - 2; y <= nowY + 12; y++) { const d = mod(yrB(y) - sb, 12); if (d === 0 && y + 2 >= nowY) { first = y; break; } }
      const inNow = first !== null && first <= nowY;
      add('삼재', '三災', `${BH[sb]}${BH[(sb + 1) % 12]}${BH[(sb + 2) % 12]}년 · ${inNow ? '지금 해당' : '다음'} ${first}~${first + 2}년`, '', '생년지 삼합 기준 배당표 (현대 통행 — 김상한(2026, 『실천민속학연구』 48)은 이 배당표가 송대 『太上玄靈北斗本命延生經註』에 가장 이르게 보이며, 명리 원전에서는 신살로 정식화된 용례가 확인되지 않는다고 함)');
    }
    const BHD = ['甲辰', '乙未', '丙戌', '丁丑', '戊辰', '壬戌', '癸丑'];
    P.forEach(([k, p]) => { if (BHD.includes(GZ(p.stem, p.branch))) add('백호대살', '白虎大煞', k + '주', '', '甲辰·乙未·丙戌·丁丑·戊辰·壬戌·癸丑 (현대 통행 — 김만태(2025)는 후천팔괘 구궁에 60갑자를 배속한 데서 나온 것으로 설명)'); });
    return out;
  }

  // ================= 납음(納音)·원국 간지 관계 =================
  // 납음 30종: 『三命通會』 卷1 論納音取象 소제목 그대로 (甲子乙丑海中金 … 壬戌癸亥大海水)
  const NAYIN = ['海中金', '爐中火', '大林木', '路旁土', '劍鋒金', '山頭火', '澗下水', '城頭土', '白蠟金', '楊柳木', '井泉水', '屋上土', '霹靂火', '松柏木', '長流水',
    '砂中金', '山下火', '平地木', '壁上土', '金箔金', '覆燈火', '天河水', '大驛土', '釵釧金', '桑柘木', '大溪水', '砂中土', '天上火', '石榴木', '大海水'];
  const nayin = (stem, branch) => { const i = mod(6 * stem - 5 * branch, 60); return NAYIN[Math.floor(i / 2)]; };
  // 『三命通會』 卷2: 論十干合·論支元六合·論支元三合·論三刑·論沖擊·論六害. 破·方합(三會)·천간충은 이 책에 정의가 없어 src:0
  const GAN_HE_HUA = ['土', '金', '水', '木', '火'];   // 甲己·乙庚·丙辛·丁壬·戊癸
  const SANHE = [[8, 0, 4, '水'], [11, 3, 7, '木'], [2, 6, 10, '火'], [5, 9, 1, '金']];   // 申子辰·亥卯未·寅午戌·巳酉丑
  const FANGHE = [[2, 3, 4, '木'], [5, 6, 7, '火'], [8, 9, 10, '金'], [11, 0, 1, '水']];
  const PO_PAIRS = ['0-9', '1-4', '2-11', '3-6', '5-8', '7-10'];
  const HAI_PAIRS = ['0-7', '1-6', '2-5', '3-4', '8-11', '9-10'];
  const XING3 = { 2: 5, 5: 8, 8: 2, 1: 10, 10: 7, 7: 1, 0: 3, 3: 0 };   // 寅刑巳 巳刑申 申刑寅 · 丑刑戌 戌刑未 未刑丑 · 子卯 相刑
  const ZIXING = [4, 6, 9, 11];   // 辰午酉亥 自刑
  function relations(bazi, timeKnown) {
    const P = [['년', bazi.year], ['월', bazi.month], ['일', bazi.day]]; if (timeKnown) P.push(['시', bazi.hour]);
    const out = []; const has = (a, b, list) => list.includes(`${Math.min(a, b)}-${Math.max(a, b)}`);
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const [ki, A] = P[i], [kj, B] = P[j], w = `${ki}·${kj}`;
      if (mod(A.stem - B.stem, 10) === 5) out.push({ k: '천간합', t: `${w} ${SH[A.stem]}${SH[B.stem]}합(化${GAN_HE_HUA[Math.min(A.stem, B.stem) % 5]})`, src: 1 });
      if (Math.abs(A.stem - B.stem) === 6 && Math.min(A.stem, B.stem) <= 3) out.push({ k: '천간충', t: `${w} ${SH[A.stem]}${SH[B.stem]}충`, src: 0 });
      const a = A.branch, b = B.branch, n = `${BH[a]}${BH[b]}`;
      if (mod(a + b, 12) === 1) out.push({ k: '육합', t: `${w} ${n}합`, src: 1 });
      if (Math.abs(a - b) === 6) out.push({ k: '충', t: `${w} ${n}충`, src: 1 });
      if (XING3[a] === b || XING3[b] === a) out.push({ k: '형', t: `${w} ${n}형`, src: 1 });
      if (a === b && ZIXING.includes(a)) out.push({ k: '형', t: `${w} ${n} 자형`, src: 1 });
      if (has(a, b, HAI_PAIRS)) out.push({ k: '해', t: `${w} ${n}해(六害)`, src: 1 });
      if (has(a, b, PO_PAIRS)) out.push({ k: '파', t: `${w} ${n}파`, src: 0 });
    }
    const brs = P.map(x => x[1].branch);
    const grp = (G, kind, src) => G.forEach(g => { const c = g.slice(0, 3).filter(x => brs.includes(x)).length; if (c === 3) out.push({ k: kind, t: `${g.slice(0, 3).map(x => BH[x]).join('')} ${kind}(${g[3]}국)`, src }); else if (c === 2 && kind === '삼합' && brs.includes(g[1])) out.push({ k: '반합', t: `${g.slice(0, 3).filter(x => brs.includes(x)).map(x => BH[x]).join('')} 반합(${g[3]})`, src: 0 }); });
    grp(SANHE, '삼합', 1); grp(FANGHE, '방합', 0);
    return out;
  }

  // ================= 대육임 =================
  const JIGUNG = [2, 4, 5, 7, 5, 7, 8, 10, 11, 1];
  const GENERALS = ['귀인', '등사', '주작', '육합', '구진', '청룡', '천공', '백호', '태상', '현무', '태음', '천후'];
  // 12천장의 길흉과 주관사: 『六壬大全』 卷2 「十二將釋」 각 론(論)의 첫 정의를 옮김.
  const GEN_SRC = {
    '귀인': ['吉', '貴人專主錢財、喜慶、詔命之事'],
    '등사': ['凶', '蛇主文字、虛譽、公信、小財…其戾主火燭、驚恐、怪夢、官司、口舌、血光'],
    '주작': ['凶', '雀得地主文章、印信、勑命…失地則主火燭、口舌、公訟、文字、財物損失'],
    '육합': ['吉', '六合主婚姻、喜慶、信息、求望、交易、胎產、媒妁、牙保、陰私、財物'],
    '구진': ['凶', '勾陳主兵戈、官訟、公事、印信…占望信息財帛出行，俱主留滯'],
    '청룡': ['吉', '青龍主文字、財帛、舟車、林木、衣服、書契、官府、升遷、婚姻、喜慶'],
    '천공': ['凶', '天空主奴婢、公吏、市井、小人…其戾主口舌、脫空、不實、虛偽、巧詐'],
    '백호': ['凶', '白虎主道路、信息、兵戈、動眾、威權…其戾主孝服、哭泣、死喪、疾病'],
    '태상': ['吉', '太常主文章、印綬、公裳、服飾、信息、交關、酒食、宴樂、絹帛、田地'],
    '현무': ['凶', '玄武…其戾主失脫、盜賊、奸詐、小人、陰私不明、走失'],
    '태음': ['吉', '太陰主婦女、財帛、金銀、錢物、陰私、喜慶、婚姻'],
    '천후': ['吉', '天后主宮庭、陰私、喜慶、婦人、財物、婚姻、胎產、恩澤']
  };
  const GEN_MEAN = { '귀인': '吉 · 재물·경사·윗사람의 명', '등사': '凶 · 놀람·괴이·구설·화재', '주작': '凶 · 문서·소식, 잘못되면 구설·송사', '육합': '吉 · 혼인·거래·중개·소식', '구진': '凶 · 다툼·송사·일의 지체', '청룡': '吉 · 재물·승진·경사', '천공': '凶 · 헛됨·속임·허사', '백호': '凶 · 질병·상복·사고', '태상': '吉 · 문서·인수·음식·의복', '현무': '凶 · 도난·분실·은밀한 일', '태음': '吉 · 여성·재물·숨은 경사', '천후': '吉 · 혼인·여성·은택' };
  // 천을귀인 晝·暮: 『六壬大全』 본문 예시와 20칸 모두 대조함.
  //  권12 旬空條 「甲寅旬…甲戊庚乙己五日旦貴空」(甲戊庚 晝丑, 乙己 晝子), 「庚寅辛卯日…辛日旦貴空」(辛 晝午),
  //  「庚戌辛亥日…辛日夜貴空」(辛 夜寅), 「壬寅癸卯日…晝貴尤不得力」(壬癸 晝巳), 「甲戊庚日 丑未爲晝夜貴」,
  //  권8 「丁酉日 干上酉 支上亥 四課皆是晝夜貴」·「丙丁日亥加未 酉加巳 兩貴」, 권11 「六己日申爲夜貴」·「六癸日以卯爲夜貴」.
  //  순역: 권2 「地盤定順逆之序… 順治謂在天門(亥)之前 地戶(巳)之後」 → 귀인이 지반 亥~辰이면 순행.
  //  晝·夜 구분은 dayNightAt (실제 일출·일몰).
  const GUIREN = { day: [1, 0, 11, 11, 1, 0, 1, 6, 5, 5], night: [7, 8, 9, 9, 7, 8, 7, 2, 3, 3] };
  const XING_NEXT = { 0: 3, 3: 0, 2: 5, 5: 8, 8: 2, 1: 10, 10: 7, 7: 1 };
  // 晝·夜 판정: 『六壬大全』 卷11 「太陽照武」 「尤宜逐季推尋日出日入之時，極準。如止以卯爲日出，酉爲日入…」
  //  → 그날 그 장소의 실제 일출·일몰(태양 윗가장자리, 대기차 포함: 고도 −0.833°)로 가른다. 계산 불가 시 卯~申 정시 구분.
  const ASTRO = () => root.Astronomy || (typeof require === 'function' ? (() => { try { return require('../vendor/astronomy.browser.min.js'); } catch (e) { return null; } })() : null);
  function dayNightAt(utcMs, loc, hour) {
    const A = ASTRO();
    if (!A || utcMs == null || !loc) return { isDay: hour >= 3 && hour <= 8, rule: '卯~申 정시 구분' };
    const obs = new A.Observer(loc.lat, loc.lon, 0);
    const t = A.MakeTime(new Date(utcMs));
    const eq = A.Equator('Sun', t, obs, true, true);
    const alt = A.Horizon(t, obs, eq.ra, eq.dec).altitude; // 기하 고도(대기차 미포함) — 일출·일몰 기준 −0.833°와 같은 정의
    const kst = (d) => { const k = new Date(d.date.getTime() + 9 * 3600e3); return `${String(k.getUTCHours()).padStart(2, '0')}:${String(k.getUTCMinutes()).padStart(2, '0')}`; };
    const k0 = new Date(utcMs + 9 * 3600e3); k0.setUTCHours(0, 0, 0, 0);
    const mid = A.MakeTime(new Date(k0.getTime() - 9 * 3600e3));
    const rise = A.SearchRiseSet('Sun', obs, +1, mid, 1), set = A.SearchRiseSet('Sun', obs, -1, mid, 1);
    return { isDay: alt > -0.8333, rule: '실제 일출·일몰', rise: rise ? kst(rise) : null, set: set ? kst(set) : null, place: loc.name };
  }
  function liuren(moment, loc) {
    const t = moment.term24;
    const q = t.idx % 2 === 1 ? t.idx : mod(t.idx - 1, 24);
    const jiang = mod(12 - (q - 1) / 2, 12);
    const hour = moment.hour.branch;
    const heaven = (e) => mod(jiang + e - hour, 12);
    const earthUnder = (h) => mod(h - jiang + hour, 12);
    const ds = moment.day.stem, db = moment.day.branch;
    const jg = JIGUNG[ds];
    const k1 = { lowerEl: stemEl(ds), lowerTxt: SH[ds], upper: heaven(jg) };
    const k2 = { lowerEl: brEl(k1.upper), lowerTxt: BH[k1.upper], upper: heaven(k1.upper) };
    const k3 = { lowerEl: brEl(db), lowerTxt: BH[db], upper: heaven(db) };
    const k4 = { lowerEl: brEl(k3.upper), lowerTxt: BH[k3.upper], upper: heaven(k3.upper) };
    const ke = [k1, k2, k3, k4];
    const yangDay = ds % 2 === 0;
    const pickBiyong = (list) => {
      const same = list.filter(b => (b % 2 === 0) === yangDay);
      return same.length === 1 ? { b: same[0], how: '비용(比用)' } : null;
    };
    // 섭해(涉害) — 『六壬大全』 권7: "以涉地盤歸本家受克深處爲用". 후보가 앉은 자리 다음 칸부터 제자리(본가)까지
    // 지반을 순행하며 후보를 극하는 자리(지지 + 그 자리에 기궁한 천간)를 센다(출발 자리·본가 제외).
    // 같으면 맹(寅申巳亥) 위(見機格) → 맹이 없으면 중(子午卯酉) 위(察微格) → 강일 간상·유일 지상(綴瑕格).
    let sheGe = '';
    const sheHai = (list) => {
      const depth = (c) => {
        let n = 0;
        for (let p = mod(earthUnder(c) + 1, 12), step = 0; step < 12 && p !== c; p = mod(p + 1, 12), step++) {
          const els = [brEl(p)].concat([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter(st => JIGUNG[st] === p).map(stemEl));
          els.forEach(e => { if (rel(e, brEl(c)) === 2) n++; });
          if (p === c) break;
        }
        return n;
      };
      const ds2 = list.map(c => ({ c, d: depth(c) }));
      const max = Math.max(...ds2.map(x => x.d));
      const top = ds2.filter(x => x.d === max).map(x => x.c);
      if (top.length === 1) { sheGe = ''; return top[0]; }
      const meng = top.filter(b => [2, 5, 8, 11].includes(earthUnder(b)));
      if (meng.length === 1) { sheGe = '·견기격'; return meng[0]; }
      const zhong = top.filter(b => [0, 3, 6, 9].includes(earthUnder(b)));
      if (!meng.length && zhong.length === 1) { sheGe = '·찰미격'; return zhong[0]; }
      // 綴瑕格: 강일은 일상(1과)부터, 유일은 진상(3과)부터 사과 순서로 먼저 보이는 것
      const order = (yangDay ? [k1, k2, k3, k4] : [k3, k4, k1, k2]).map(k => k.upper);
      sheGe = '·철하격';
      return order.find(u => top.includes(u)) ?? top[0];
    };
    let chu, method, mid, end;
    const uniq = (a) => [...new Set(a)];
    const below = uniq(ke.filter(k => rel(k.lowerEl, brEl(k.upper)) === 2).map(k => k.upper));   // 하적상: 아래가 위를 극
    const above = uniq(ke.filter(k => rel(brEl(k.upper), k.lowerEl) === 2).map(k => k.upper));   // 상극하: 위가 아래를 극
    const normalChain = (c) => { const m2 = heaven(c); return [m2, heaven(m2)]; };
    if (jiang === hour) {
      // 복음: 극이 있으면 극을, 없으면 양일 간상신·음일 지상신을 초전으로. 중·말전은 형(刑)으로 잇는다
      const kc = below.length ? below : above;
      chu = kc.length === 1 ? kc[0] : (yangDay ? k1.upper : k3.upper);
      const nx = (b) => XING_NEXT[b] !== undefined ? XING_NEXT[b] : mod(b + 6, 12);
      mid = nx(chu); end = nx(mid); method = '복음과(伏吟課)';
    } else {
      const cand = below.length ? below : above;
      if (cand.length) {
        if (cand.length === 1) { chu = cand[0]; method = below.length ? '중심과(重審·하적상)' : '원수과(元首·상극하)'; }
        else {
          const by = pickBiyong(cand);
          if (by) { chu = by.b; method = '지일과(知一·비용)'; }
          else {
            const same = cand.filter(x => (x % 2 === 0) === yangDay);
            chu = sheHai(same.length ? same : cand); method = `섭해과(涉害${sheGe})`;
          }
        }
        [mid, end] = normalChain(chu);
        if (Math.abs(jiang - hour) === 6) method = '반음과(返吟)·' + method;
      } else if (Math.abs(jiang - hour) === 6) {
        chu = yeokmaOf(db); mid = k3.upper; end = k1.upper; method = '반음과(返吟·정란사)';
      } else {
        const me = stemEl(ds);
        const shenKe = uniq([k2, k3, k4].filter(k => rel(brEl(k.upper), me) === 2).map(k => k.upper));
        const riKe = uniq([k2, k3, k4].filter(k => rel(me, brEl(k.upper)) === 2).map(k => k.upper));
        const yk = shenKe.length ? shenKe : riKe;
        // 『六壬大全』 八專課 「凡干支同位無克 取陽順陰逆三神爲用…八專日有五 除癸丑日俱有克 無克者甲寅、庚申」:
        //  간지가 같은 자리이고 상하극이 없으면 요극을 보지 않고 팔전으로 정한다(원문 예: 甲寅日辰時丑將 → 丑亥亥).
        if (jg === db) {
          chu = yangDay ? mod(k1.upper + 2, 12) : mod(k4.upper - 2, 12);
          mid = k1.upper; end = k1.upper; method = '팔전과(八專)';
        } else if (yk.length) {
          chu = yk.length === 1 ? yk[0] : ((pickBiyong(yk) || {}).b ?? yk[0]);
          [mid, end] = normalChain(chu); method = shenKe.length ? '요극과(遙剋·호시 蒿矢)' : '요극과(遙剋·탄사 彈射)';
        } else if (uniq(ke.map((k, i) => (i === 0 ? BH[jg] : k.lowerTxt) + BH[k.upper])).length < 4) {   // 사과 불비: 일간은 기궁 자리로 비교
          chu = yangDay ? heaven(JIGUNG[(ds + 5) % 10]) : mod(db + 4, 12);
          mid = k1.upper; end = k1.upper; method = '별책과(別責)';
        } else {
          if (yangDay) { chu = heaven(9); mid = k3.upper; end = k1.upper; }
          else { chu = earthUnder(9); mid = k1.upper; end = k3.upper; }
          method = '묘성과(昴星)';
        }
      }
    }
    const dn = dayNightAt(moment.utcMs, loc, hour), isDay = dn.isDay;
    const G = (isDay ? GUIREN.day : GUIREN.night)[ds];
    const gEarth = earthUnder(G);
    const dir = [11, 0, 1, 2, 3, 4].includes(gEarth) ? 1 : -1;
    const genOf = (b) => GENERALS[mod(dir * (b - G), 12)];
    const relOf = (b) => SIX_REL[rel(stemEl(ds), brEl(b))];
    const chuan = [chu, mid, end].map(b => ({ b, gz: BH[b], kr: BK[b], gen: genOf(b), rel: relOf(b) }));
    const plate = [];
    for (let e = 0; e < 12; e++) plate.push({ earth: e, heaven: heaven(e), gen: genOf(heaven(e)) });
    return {
      jiang, jiangName: BH[jiang], hour, isDay, dn, method, guiren: BH[G], dir: dir === 1 ? '순행' : '역행',
      ke: ke.map((k, i) => ({ n: i + 1, lower: k.lowerTxt, upper: BH[k.upper], gen: genOf(k.upper) })),
      chuan, plate, GEN_MEAN, GEN_SRC, termName: t.name
    };
  }

  // ================= 자미두수 =================
  const NAYIN_EL = '金火木土金火水土金木水土火木水金火木土金火水土金木水土火木水';
  const GUK = { '水': 2, '木': 3, '金': 4, '土': 5, '火': 6 };
  const GUK_NAME = { 2: '수2국', 3: '목3국', 4: '금4국', 5: '토5국', 6: '화6국' };
  const ZW_PALACES = ['명궁', '형제궁', '부처궁', '자녀궁', '재백궁', '질액궁', '천이궁', '노복궁', '관록궁', '전택궁', '복덕궁', '부모궁'];
  // 14주성 성정: 『紫微斗數全書』 卷一 「諸星問答論」 각 「問○○所主若何」 답의 첫 대목(원문 4번째 칸). 우리말은 그 요지.
  const ZW_STAR_INFO = {
    '자미': ['紫微', '중천의 존성으로 제좌(帝座)이며, 조화의 중추를 쥐고 인생을 주재하는 별입니다.', '제좌', '紫微屬土，乃中天之尊星爲帝座，主掌造化樞機，人生主宰'],
    '천기': ['天機', '남두의 선성(善星)으로, 길성이 모이면 만사가 좋고 예불·육친 공경·산림·승도에 이롭습니다. 모질고 어질지 못한 마음이 없습니다.', '선성', '天機屬木，南斗第三益算之善星也…逢諸吉咸集，則萬事皆善'],
    '태양': ['太陽', '해의 정기로 귀기(貴氣)를 주어 문·무에 쓰입니다. 길성이 모이면 상서롭고, 흉성 자리에서는 애만 씁니다.', '귀기', '太陽星屬火，日之精也…在數主人有貴氣，能爲文爲武'],
    '무곡': ['武曲', '재백궁의 주인으로 성품이 굳세고 결단이 있으며, 기쁨과 노여움, 복과 재앙이 함께 있습니다.', '재백', '武曲北斗第六星，屬金，乃財帛宮主…主於人，性剛果決，有喜有怒，可福可災'],
    '천동': ['天同', '복덕궁의 주재로 복을 더하고 상서로움을 보탭니다. 사람됨이 청렴하고 용모가 맑습니다.', '복덕', '天同星屬水…爲福德宮之主宰…爲人廉潔，貌稟淸奇'],
    '염정': ['廉貞', '품계와 권령을 맡으나 묘왕에 들지 못하면 살(殺)로 변합니다. 마음이 모질고 성정이 거칠 수 있으나, 자미를 만나면 위권, 녹존을 만나면 부귀를 얻습니다.', '권령', '廉貞屬火…在斗司品秩，在數司權令…逢帝座執威權，遇祿存主富貴'],
    '천부': ['天府', '재백의 주재이자 남두의 연수해액(延壽解厄)의 별로, 길성을 만나면 부귀의 바탕이 됩니다.', '재고', '天府屬土，南斗主令第一星也。爲財帛之主宰…會吉皆爲富貴之基'],
    '태음': ['太陰', '물의 정기로 전택의 주인이며 부(富)로 화합니다. 총명하고 수려하며 성품이 단아합니다.', '전택', '太陰乃水之精，爲田宅主，化富…其爲人也聰明俊秀，其稟性也端雅純祥'],
    '탐랑': ['貪狼', '화복을 주관하는 도화의 별입니다. 묘락궁에서는 상서롭고 아니면 화가 되며, 들뜨고 꾀를 부리다 일을 그르치기 쉽습니다.', '도화', '貪狼北斗解厄之神…化氣爲桃花…乃主禍福之神…好高吟浮蕩，作巧成拙'],
    '거문': ['巨門', '어둠(暗)으로 화하는 별로, 신명궁에 있으면 평생 구설과 시비를 부릅니다.', '시비', '巨門屬水、金…化氣爲暗。在身命一生招口舌之非'],
    '천상': ['天相', '인(印)으로 화하는 관록의 문성으로, 말이 진실하고 남의 어려움에 측은한 마음을 가집니다.', '인수', '天相屬水…化氣曰印，是爲官祿文星…言語誠實，事不虛僞'],
    '천량': ['天梁', '수명과 음덕(蔭)을 맡아 사나움을 상서로움으로 바꿉니다. 성정이 시원하고 곧으며 일에 임해 결단합니다.', '음덕', '天梁屬土…司壽化氣爲蔭爲福壽…於人命則性情磊落…臨事果決'],
    '칠살': ['七殺', '두성(斗星) 가운데 상장(上將)이자 성패의 고진(孤辰)입니다. 몸은 반드시 고난을 겪으며, 한(限)이 돕지 않으면 위태롭습니다.', '상장', '七殺…乃斗中之上將，實成敗之孤辰…主於身定歷艱辛'],
    '파군': ['破軍', '모(耗)로 화하는 살기(殺氣)의 별로, 자·오궁에서 입묘합니다. 사납고 교활하며 남과 잘 어울리지 못한다고 했습니다.', '소모', '破軍屬水，北斗第七星也…在天爲殺氣，在數爲耗星，故化氣曰耗']
  };
  // 생년 사화(祿·權·科·忌): 『紫微斗數全書』 卷二 「安祿權科忌四星變化訣」 — 甲廉破武陽 乙機梁紫月 丙同機昌廉 丁月同機巨 戊貪月弼機
  //  己武貪梁曲 庚日武陰同 辛巨陽曲昌 壬梁紫府武 癸破巨陰貪. (『全集』 계열은 壬 화과를 좌보로 둠)
  const SIHUA = [
    ['염정', '파군', '무곡', '태양'], ['천기', '천량', '자미', '태음'], ['천동', '천기', '문창', '염정'], ['태음', '천동', '천기', '거문'],
    ['탐랑', '태음', '우필', '천기'], ['무곡', '탐랑', '천량', '문곡'], ['태양', '무곡', '태음', '천동'], ['거문', '태양', '문곡', '문창'],
    ['천량', '자미', '천부', '무곡'], ['파군', '거문', '태음', '탐랑']
  ];
  // 안성법 출처: 『紫微斗數全書』 卷二 — 安身命例(寅起正月 順數生月, 逆數生時 安命·順數 安身), 起五行寅例·納音歌(五行局),
  //  安南北斗諸星訣(紫微天機逆行旁 隔一陽武天同當…/天府太陰與貪狼…七殺空三破軍位), 安文昌文曲·左輔右弼·天魁天鉞·祿存·擎羊陀羅·天空地劫訣,
  //  安命主·安身主. 紫微 자리 산법은 같은 곳 「正月初一生者是火局 酉宮起紫微」 예와 일치함.
  //  대한: 『全書』 安大限訣 「陽男陰女從命前一宮起順行(是父母宮) 陰男陽女從命後一宮起逆行(是兄弟宮)」, 첫 대한은 오행국 수의 나이부터.
  //   (『全集』 계열은 명궁에서 시작 — 화면에 고지)
  //  소한: 安小限訣 「不論陰陽 男俱順數 女俱逆數 寅午戌人起辰宮 申子辰人自戌宮 巳酉丑人起未宮 亥卯未人起丑宮」 (1세가 그 궁).
  //  화성·영성: 安火鈴二星訣 「寅午戌人丑卯方 申子辰人寅戌揚 巳酉丑人卯戌位 亥卯未人酉戌房」 — 子시를 그 궁에 두고 생시까지 셈.
  //   세는 방향은 노래에 없어 둘 다 순행으로 함(화면에 고지).
  //  천상·천사: 安天傷天使訣 「天傷安在奴僕宮 天使安在疾厄宮」.
  //  천괴·천월: 『全書』 「甲戊庚牛羊 乙己鼠猴鄉 六辛逢虎馬 壬癸兔蛇藏 丙丁豬雞位」. 辛의 괴·월 배정은 『六壬大全』 晝貴(午)를 괴로 둠.
  const SIHUA_NAME = ['화록', '화권', '화과', '화기'];
  const LUCUN = [2, 3, 5, 6, 5, 6, 8, 9, 11, 0];
  const KUI_YUE = [[1, 7], [0, 8], [11, 9], [11, 9], [1, 7], [0, 8], [1, 7], [6, 2], [3, 5], [3, 5]];
  const MINGZHU = ['탐랑', '거문', '녹존', '문곡', '염정', '무곡', '파군', '무곡', '염정', '문곡', '녹존', '거문'];
  const SHENZHU = ['화성', '천상', '천량', '천동', '문창', '천기', '화성', '천상', '천량', '천동', '문창', '천기'];
  function ziwei(lunar, hourBranch, gender, targetYear, method) {
    const modern = method === 'modern';   // 현대 통행(『全集』·중주파 계열): 대한 명궁 기점, 장생 음양남녀, 壬 화과 좌보
    let lm = lunar.m, ld = lunar.d;
    let leapNote = '';
    // 『紫微斗數全書』 卷二 安身命例: 「閏月正月生者要在二月內起安身命，凡有閏月具要依此爲例」 → 윤달생은 모두 다음 달로 안성.
    if (lunar.leap) { lm = lm % 12 + 1; leapNote = '윤달생 → 다음 달로 안성 (『紫微斗數全書』 安身命例)'; }
    const h = hourBranch;
    const ys = mod(lunar.y - 4, 10), yb = mod(lunar.y - 4, 12);
    const ming = mod(2 + (lm - 1) - h, 12);
    const shen = mod(2 + (lm - 1) + h, 12);
    const stemOfBranch = (b) => mod([2, 4, 6, 8, 0][ys % 5] + mod(b - 2, 12), 10);
    const mingStem = stemOfBranch(ming);
    const nayin = NAYIN_EL[Math.floor(idx60(mingStem, ming) / 2)];
    const guk = GUK[nayin];
    let x = 0; while ((ld + x) % guk !== 0) x++;
    const qq = (ld + x) / guk;
    let zw = 2 + (qq - 1) + (x % 2 === 1 ? -x : x);
    zw = mod(zw, 12);
    const tf = mod(4 - zw, 12);
    const stars = {};
    const put = (b, name, kind) => { (stars[mod(b, 12)] = stars[mod(b, 12)] || []).push({ name, kind }); };
    [['자미', 0], ['천기', -1], ['태양', -3], ['무곡', -4], ['천동', -5], ['염정', -8]].forEach(([n, o]) => put(zw + o, n, 'main'));
    [['천부', 0], ['태음', 1], ['탐랑', 2], ['거문', 3], ['천상', 4], ['천량', 5], ['칠살', 6], ['파군', 10]].forEach(([n, o]) => put(tf + o, n, 'main'));
    put(10 - h, '문창', 'aux'); put(4 + h, '문곡', 'aux');
    put(4 + lm - 1, '좌보', 'aux'); put(10 - (lm - 1), '우필', 'aux');
    put(KUI_YUE[ys][0], '천괴', 'aux'); put(KUI_YUE[ys][1], '천월', 'aux');
    put(LUCUN[ys], '녹존', 'lucky'); put(LUCUN[ys] + 1, '경양', 'bad'); put(LUCUN[ys] - 1, '타라', 'bad');
    put(11 + h, '지겁', 'bad'); put(11 - h, '지공', 'bad');
    const HL = { 2: [1, 3], 6: [1, 3], 10: [1, 3], 8: [2, 10], 0: [2, 10], 4: [2, 10], 5: [3, 10], 9: [3, 10], 1: [3, 10], 11: [9, 10], 3: [9, 10], 7: [9, 10] }[yb];
    put(HL[0] + h, '화성', 'bad'); put(HL[1] + h, '영성', 'bad');
    put(ming - 7, '천상(天傷)', 'bad'); put(ming - 5, '천사(天使)', 'bad');
    // 잡요(雜曜): 全書 卷二 각 安星訣 그대로
    put({ 2: 8, 6: 8, 10: 8, 8: 2, 0: 2, 4: 2, 5: 11, 9: 11, 1: 11, 11: 5, 3: 5, 7: 5 }[yb], '천마', 'minor');   // 安天馬星訣
    put(9 + lm - 1, '천형', 'minorBad'); put(1 + lm - 1, '천요', 'minor');                                      // 安天刑天姚星訣
    put(4 + (lm - 1) + (ld - 1), '삼태', 'minor'); put(10 - (lm - 1) - (ld - 1), '팔좌', 'minor');               // 安三台八座二星訣
    put(6 - yb, '천곡', 'minorBad'); put(6 + yb, '천허', 'minorBad');                                            // 安天哭天虛星訣
    put(4 + yb, '용지', 'minor'); put(10 - yb, '봉각', 'minor');                                                 // 安龍池鳳閣訣
    put(6 + h, '태보', 'minor'); put(2 + h, '봉고', 'minor');                                                    // 安台輔·封誥訣
    put(3 - yb, '홍란', 'minor'); put(3 - yb + 6, '천희', 'minor');                                              // 安紅鸞天喜訣
    put(10 - yb, '해신', 'minor');                                                                               // 安天德月德解神訣 「解神從戌上起子 逆數至當生年太歲」
    { const j = [8, 6, 4, 2, 0][ys % 5]; put(j, '절공', 'minorBad'); put(j + 1, '절공', 'minorBad'); }            // 安截路空亡訣
    { const x0 = mod(yb - ys, 12); put(x0 - 2, '순공', 'minorBad'); put(x0 - 1, '순공', 'minorBad'); }            // 安旬中空亡訣
    const sihua = {};
    SIHUA[ys].forEach((n, i) => { sihua[modern && ys === 8 && i === 2 ? '좌보' : n] = SIHUA_NAME[i]; });
    const yangYear = ys % 2 === 0;
    const forward = (yangYear && gender !== 'F') || (!yangYear && gender === 'F');
    // 博士 12신 (安十二宮太歲殺祿訣): 祿存에서 시작, 陽男陰女 順 · 陰男陽女 逆
    const BOSHI = ['박사', '역사', '청룡', '소모', '장군', '주서', '비렴', '희신', '병부', '대모', '복병', '관부'];
    const boshiAt = {}; BOSHI.forEach((n, k) => { boshiAt[mod(LUCUN[ys] + (forward ? k : -k), 12)] = n; });
    // 장생 12신: 「火局命寅起長生 木局命亥 水局命申 金局命巳 土局命申」, 男命順數 女命逆數
    const CS12 = ['장생', '목욕', '관대', '임관', '제왕', '쇠', '병', '사', '묘', '절', '태', '양'];
    const csStart = { 6: 2, 3: 11, 2: 8, 4: 5, 5: 8 }[guk];
    const csAt = {}; CS12.forEach((n, k) => { csAt[mod(csStart + ((modern ? !forward : gender === 'F') ? -k : k), 12)] = n; });
    // 斗君 (安斗君訣): 流年太歲宮에서 正月을 일으켜 生月까지 逆, 다시 子를 일으켜 生時까지 順
    const doujun = targetYear ? mod(mod(targetYear - 4, 12) - (lm - 1) + h, 12) : null;
    const palaces = [];
    for (let i = 0; i < 12; i++) {
      const b = mod(ming - i, 12);
      const steps = modern ? (forward ? mod(b - ming, 12) : mod(ming - b, 12)) : forward ? mod(b - (ming + 1), 12) : mod((ming - 1) - b, 12);
      palaces.push({
        i, name: ZW_PALACES[i], branch: b, stem: stemOfBranch(b), isShen: b === shen,
        stars: (stars[b] || []).map(s => ({ ...s, hua: sihua[s.name] || null })),
        daxian: [guk + steps * 10, guk + steps * 10 + 9], boshi: boshiAt[b], changsheng: csAt[b], isDoujun: b === doujun
      });
    }
    const xsStart = { 2: 4, 6: 4, 10: 4, 8: 10, 0: 10, 4: 10, 5: 7, 9: 7, 1: 7, 11: 1, 3: 1, 7: 1 }[yb];
    const age = targetYear ? targetYear - lunar.y + 1 : null;
    const xiaoxian = age && age > 0 ? { age, branch: mod(xsStart + (gender === 'F' ? -(age - 1) : age - 1), 12) } : null;
    if (xiaoxian) xiaoxian.palace = palaces.find(p => p.branch === xiaoxian.branch).name;
    const curDaxian = age ? palaces.find(p => age >= p.daxian[0] && age <= p.daxian[1]) : null;
    const mainOf = (p) => p.stars.filter(s => s.kind === 'main').map(s => s.name);
    const mingP = palaces[0];
    let mingMain = mainOf(mingP), borrowed = false;
    if (!mingMain.length) { mingMain = mainOf(palaces[6]); borrowed = true; }
    const huaPalace = {};
    palaces.forEach(p => p.stars.forEach(s => { if (s.hua) huaPalace[s.hua] = { palace: p.name, star: s.name }; }));
    return {
      lunarUsed: { m: lm, d: ld }, leapNote, yearGz: gz(ys, yb), ming, shen, guk, gukName: `${GUK_NAME[guk]} (${nayin})`,
      method: modern ? 'modern' : 'quanshu', zw, tf, palaces, mingMain, borrowed, forward, sihua, huaPalace, xiaoxian, curDaxian: curDaxian ? curDaxian.name : null, targetYear,
      shenPalace: palaces.find(p => p.isShen).name,
      mingzhu: MINGZHU[ming], shenzhu: SHENZHU[yb], ZW_STAR_INFO, mainOf
    };
  }

  // ================= 칠정·숙요 =================
  const SUK27 = [['묘', '昴'], ['필', '畢'], ['자', '觜'], ['삼', '參'], ['정', '井'], ['귀', '鬼'], ['류', '柳'], ['성', '星'], ['장', '張'], ['익', '翼'], ['진', '軫'], ['각', '角'], ['항', '亢'], ['저', '氐'], ['방', '房'], ['심', '心'], ['미', '尾'], ['기', '箕'], ['두', '斗'], ['여', '女'], ['허', '虛'], ['위', '危'], ['실', '室'], ['벽', '壁'], ['규', '奎'], ['루', '婁'], ['위', '胃']];
  // 27수 본명숙 성정: 『宿曜經』 卷上 「序日宿直所生品第二」 각 宿의 「此宿生人 法合…」 조항(원문은 SUK_QUOTE). 우리말은 그 요지만 옮김.
  const SUK_DESC = {"昴": "선한 생각이 많고 자녀가 많으며, 배우기를 즐기고 용모가 바릅니다. 다만 인색한 편이고 말솜씨가 좋습니다.", "畢": "재산과 자녀가 넉넉하고 총명하며 베풀기를 좋아합니다. 말수가 적고 마음이 흔들리지 않습니다.", "觜": "이름이 나고 용모가 아름다우며 마음이 깨끗합니다. 말과 행동이 신중하고 예법을 좋아합니다.", "參": "성정이 사납고 고집이 세며 성을 잘 냅니다. 구설을 조심해야 하나 일에 임해 겁이 없습니다.", "井": "재물이 있다가 없다가 하며 명성과 관직 인연이 있습니다. 관재가 있어도 풀리며, 병치레가 잦으나 자녀가 많습니다.", "鬼": "용모가 단정하고 바르며 심력이 있습니다. 견문이 넓고 재물이 풍족하며 일을 잘 처리합니다.", "柳": "잠이 많고 성정이 허하며 고집과 성냄이 있어 남에게 굽히지 않습니다. 베풀기도 좋아하나 정에 깊이 빠지기 쉽습니다.", "星": "다투기를 좋아하고 성냄을 누르지 못합니다. 노비·가축·재산이 있고 이름이 나며, 평생 기도·제사를 좋아합니다.", "張": "처첩과 자녀가 많고 말이 사람 마음에 들어 사랑을 받습니다. 스스로 모은 재물보다 남의 재물을 얻습니다.", "翼": "말·수레 타기를 좋아하고 베풀며 여기저기 다닙니다. 말이 신중하고 음악을 좋아합니다.", "軫": "보물과 재산이 있고 여러 고을을 돌아다닙니다. 시기심이 있으나 병이 적고 공덕을 세웁니다.", "角": "경영을 잘하고 가축이 넉넉하며 하는 일이 잘 맞습니다. 손재주가 좋아 사람들 마음에 듭니다.", "亢": "우두머리가 되어 이끌고 말을 잘하며 경영으로 재물을 모읍니다. 깔끔하게 꾸미고 가풍을 일으킵니다.", "氐": "복이 있고 성품이 선량하며 일을 잘 압니다. 윗사람의 총애를 받고 재물과 식구가 넉넉합니다.", "房": "위엄과 덕이 있고 자녀와 재물이 넉넉합니다. 즐겁게 살며 가문을 잇고 빛냅니다.", "心": "무리 속에서 사랑과 공경을 받고 윗사람을 섬겨 예우를 받습니다. 악을 꺾고 선을 권하며 운이 제자리를 얻습니다.", "尾": "의식이 넉넉하고 창고가 많습니다. 인색하고 다투기를 좋아하는 면이 있으며 바깥 재물을 얻습니다.", "箕": "강과 산을 다니며 경영해 이익을 얻고 고생을 잘 견딥니다. 음일과 술을 좋아하고 병치레가 있습니다.", "斗": "말을 타고 산림을 다니기를 좋아하며 어진 이와 사귑니다. 재주가 많고 재물이 넉넉합니다.", "女": "심력이 있고 병이 적으며 베풀기를 좋아합니다. 법도를 지키고 도업에 힘써 조상을 빛냅니다.", "虛": "곡식과 저축이 넉넉하고 장수하며 윗사람의 총애를 받습니다. 평생 즐겁고 고생하지 않습니다.", "危": "술과 음일을 즐기고 담이 셉니다. 사귐이 오래가지 못하나 일 처리에 능하고 약성을 압니다. 성을 잘 냅니다.", "室": "결단이 맹렬하고 성정이 사나워 성을 잘 내며 빼앗기를 좋아합니다. 밤길을 두려워하지 않으나 성급하고 자비가 적습니다.", "壁": "윗사람의 은총을 받고 성품이 신중합니다. 인색한 면이 있으나 자녀를 아끼고 베풀기도 좋아합니다.", "奎": "조상의 재산이 있고 경영으로 재물을 얻으며, 다 써도 다시 얻습니다. 일에 끝맺음이 약하나 베풀기를 좋아하고 배움을 받습니다.", "婁": "재주가 많고 병이 적으며 의술을 잘 압니다. 화합과 베풂을 좋아하고 공무에 부지런하며 신중합니다.", "胃": "담이 세고 성정이 거칠며 술과 고기를 좋아합니다. 강압적이고 성급해 원수가 생기기 쉬우나 자녀와 따르는 이가 많습니다."};
  const SUK_QUOTE = {"昴": "法合念善多男女。勤學問有容儀。性合慳澀足詞辯", "畢": "法合多財產足男女。性聰明好布施。有心路省口語。心意不翻動。行步如牛王有容儀", "觜": "法合有名聞景行。美容貌心肚慎淨。愛服藥必得力。心口隱密舉動不輕燥。爲人好法用愛禮儀", "參": "法合猛惡梗戾嗜嗔好。合口舌毒害心硬臨事不怯", "井": "法合錢財或有或無。情愛聲名作人利官。縱有官厄還得解脫。受性饒病亦多男女。高故議有急難。若論景行稍似純直", "鬼": "法合分相端政無耶僻足心力。合多聞有妻妾豐饒財寶。能檢校處分又足親", "柳": "法合軟眼饒睡性虛。梗戾嗜嗔不伏人欺。又好布施亦好解脫。耽着情事難得心腹", "星": "法合愛⿰口爭競不能自押捺⿰口蓍嗔怒。父母生存不能孝養。死後方崇祭饗追念。亦足奴婢畜乘資產。有名聞足卻泡亦多兼卻泡。一生之間好祈禱神廟", "張": "法合足妻妾多男女。出語愜人意。甚得人愛。少資財智策。亦不多業。合得人財", "翼": "法合愛騎乘鞍馬駕馭車牛。布施喫用觸處遊從。爲人穩口語。受性愛音樂", "軫": "法合有諸寶物業。合遊歷州縣。稟姓嫉妒爲人少病。能立功德兼愛車乘", "角": "法合善經營饒六畜。所作事多合。又手巧所作愜人情。只合二男", "亢": "法合統領頭首辯口詞能經營饒財物。淨潔裝束愛喫用。造功德足心力益家風", "氐": "法合有分相好供養天佛。心性解事受性良善。承君王優寵。富饒財物利智足家口", "房": "法合有威德足男女饒錢財。合快活紹本族榮家風", "心": "法合處族衆得愛敬。承事君王多蒙禮。侍摧惡獎善運命得所", "尾": "法合足衣食多庫藏。性慳澀志惡戾諍競。合得外財力性愛花藥", "箕": "法合遊涉江山經營利閨。爲人耐辛苦。立性好淫逸婦人。饒病愛酒", "斗": "法合愛鞍馬歷山林。愛祈禱祀結交賢良。多伎能足錢財", "女": "法合足心力少病。好布施守法律。勤道業榮祖宗", "虛": "法合足穀多貯積。長命富勝蒙君王寵愛。又好響禱神廟終身快樂。不合辛苦", "危": "法合嗜酒耽淫。耐辛苦心膽硬。與人結交必不久長無終始。又能處分事務解藥性多嗔", "室": "法合決猛惡。性嗜嗔愛劫奪。能夜行不怕。慮性輕燥毒害無慈悲", "奎": "法合有祖父產業。及有經營得錢財。物合用盡後更得之。事無終始爲性好布施。亦細澀業。合遊蕩足法用。慕善人作勝律儀之事。無終始賞男女。受教學典教", "婁": "法合多技能少疾病妙解醫方。性好和合布施。足田疇多遊僕從。合事君王。受性勤公務稟志慎密", "胃": "法合膽硬惡性靈耽酒嗜肉。愛驅策劫奪強暴。稟志輕躁。足怨敵。饒男女多僕從", "壁": "法合承君王恩寵。爲姓慎密慳澀有男女愛。供養天佛亦好布施。不多愛習典教"};
  // 음력 각 달 1일의 수(SUK27 색인). 『宿曜經』 卷上: 달 이름 = 그달 15일의 수(正翼·二角·三氐·四心·五箕·六女·七室·八婁·九昴·十觜·十一鬼·十二星),
  // 「從十五日下宿逆數」 → 1일은 15일 수에서 14수 거슬러 셈(牛宿 제외 27수). 윤달 규정은 경에 없어 본달 표를 씀(화면에 고지).
  const MONTH_SUK_START = [22, 24, 26, 1, 3, 5, 8, 11, 13, 15, 18, 20];
  const SIGNS = ['백양궁(양자리)', '금우궁(황소자리)', '쌍자궁(쌍둥이자리)', '거해궁(게자리)', '사자궁(사자자리)', '처녀궁(처녀자리)', '천칭궁(천칭자리)', '천갈궁(전갈자리)', '인마궁(사수자리)', '마갈궁(염소자리)', '보병궁(물병자리)', '쌍어궁(물고기자리)'];
  // 28수 거성(距星): 건륭 17년(1752) 개정 이후의 현행 거성(觜=λ Ori, 參=ζ Ori, 奎=η And, 心=σ Sco).
  // 근거: 馮時『中國古代物質文化史 天文曆法』(2013) pp.89–133, 黃一農「清前期對觜、參兩宿先後次序的爭執」(1991).
  // 좌표: J2000.0 적경·적위(도), 고유운동 μα*·μδ (mas/년) — Hipparcos(van Leeuwen 2007)·Gaia DR3, 영문 위키백과 각 별 정보상자 인용값.
  // 판정: 천체의 그날 적경이 어느 거성의 그날 적경 다음에 있는지(입숙도 = 그 거성과의 적경 차). 28수는 본래 적도좌표계이다.
  const SU28 = [
    ['각', '角', 'Spica', 201.298246, -11.161319, -42.35, -30.67],
    ['항', '亢', 'Kappa Virginis', 213.223939, -10.273704, 7.25, 139.88],
    ['저', '氐', 'Alpha2 Librae', 222.671587, -15.997236, -136.27, -59.04],
    ['방', '房', 'Pi Scorpii', 239.712972, -26.114108, -11.42, -26.83],
    ['심', '心', 'Sigma Scorpii', 245.297149, -25.592792, -10.6, -16.28],
    ['미', '尾', 'Mu1 Scorpii', 252.967630, -38.047380, -10.58, -22.06],
    ['기', '箕', 'Gamma2 Sagittarii', 271.452017, -30.424028, -48.839, -204.86],
    ['두', '斗', 'Phi Sagittarii', 281.414109, -26.990776, 50.61, 1.22],
    ['우', '牛', 'Beta Capricorni', 305.252778, -14.781408, 44.133, 0.36],
    ['여', '女', 'Epsilon Aquarii', 311.918957, -9.495777, 33.923, -34.926],
    ['허', '虛', 'Beta Aquarii', 322.889715, -5.571176, 18.77, -8.21],
    ['위', '危', 'Alpha Aquarii', 331.445981, -0.319851, 18.59, -10.45],
    ['실', '室', 'Alpha Pegasi', 346.190223, 15.205267, 60.4, -41.3],
    ['벽', '壁', 'Gamma Pegasi', 3.308963, 15.183594, 1.98, -9.28],
    ['규', '奎', 'Eta Andromedae', 14.301667, 23.417650, -43.008, -45.254],
    ['루', '婁', 'Beta Arietis', 28.660046, 20.808031, 98.74, -110.41],
    ['위', '胃', '35 Arietis', 40.862966, 27.707145, 2.06, -10.37],
    ['묘', '昴', '17 Tauri', 56.218904, 24.113336, 20.84, -46.06],
    ['필', '畢', 'Epsilon Tauri', 67.154168, 19.180434, 107.526, -36.2],
    ['자', '觜', 'Lambda Orionis', 83.784484, 9.934164, 2.896, -3.183],
    ['삼', '參', 'Zeta Orionis', 85.189694, -1.942851, 3.19, 2.03],
    ['정', '井', 'Mu Geminorum', 95.740112, 22.513583, 56.39, -110.03],
    ['귀', '鬼', 'Theta Cancri', 127.898875, 18.094419, -59.639, -56.615],
    ['류', '柳', 'Delta Hydrae', 129.414026, 5.703779, -70.19, -7.9],
    ['성', '星', 'Alpha Hydrae', 141.896847, -8.658603, -14.49, 33.25],
    ['장', '張', 'Upsilon1 Hydrae', 147.869558, -14.846603, 18.88, -21.85],
    ['익', '翼', 'Alpha Crateris', 164.943605, -18.298786, -462.303, 128.614],
    ['진', '軫', 'Gamma Corvi', 183.951545, -17.541930, -158.61, 21.86]
  ];
  const D2R = Math.PI / 180;
  const suStarCache = {};
  function su28Stars(A, time, year) {
    if (suStarCache[year]) return suStarCache[year];
    const rot = A.Rotation_EQJ_EQD(time);
    const dy = (time.tt / 365.25);                                   // J2000 이후 연수
    const ras = SU28.map(([, , , ra, dec, pmra, pmdec]) => {
      const de = dec + pmdec * dy / 3.6e6;
      const r = ra + pmra * dy / 3.6e6 / Math.cos(dec * D2R);
      const v = A.VectorFromSphere(new A.Spherical(de, r, 1), time);
      return mod(A.EquatorFromVector(A.RotateVector(rot, v)).ra * 15, 360); // 그날의 평균 적도·춘분점 기준
    });
    return (suStarCache[year] = ras);
  }
  // 황경·황위(그날 기준) → 적경(도)
  function eclToRa(lon, lat, epsDeg) {
    const l = lon * D2R, b = (lat || 0) * D2R, e = epsDeg * D2R;
    return mod(Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l)) / D2R, 360);
  }
  function su28Of(ra, stars) {
    let best = -1, bestOff = 999;
    stars.forEach((sr, i) => { const off = mod(ra - sr, 360); if (off < bestOff) { bestOff = off; best = i; } });
    const s = SU28[best];
    return { k: s[0], h: s[1], deg: Math.round(bestOff * 10) / 10, label: `${s[0]}(${s[1]}) ${bestOff.toFixed(1)}°` };
  }
  function astro(moment, lunar, city) {
    const sukIdx = mod(MONTH_SUK_START[(lunar.m - 1) % 12] + lunar.d - 1, 27);
    const suk = SUK27[sukIdx];
    const res = { honmyeong: { k: suk[0], h: suk[1], desc: SUK_DESC[suk[1]], quote: SUK_QUOTE[suk[1]], leap: !!lunar.leap }, bodies: [], available: false };
    const A = root.Astronomy || (typeof require === 'function' ? (() => { try { return require('astronomy-engine'); } catch (e) { return null; } })() : null);
    if (!A) return res;
    const date = new Date(moment.utcMs);
    const time = A.MakeTime(date);
    const yr = date.getUTCFullYear();
    const eclOf = (body) => {
      if (body === 'Sun') { const p = A.SunPosition(time); return [p.elon, p.elat]; }
      if (body === 'Moon') { const p = A.EclipticGeoMoon(time); return [p.lon, p.lat]; }
      const p = A.Ecliptic(A.GeoVector(A.Body[body], time, true)); return [p.elon, p.elat];
    };
    const list = [['Sun', '태양(太陽)'], ['Moon', '태음(太陰·달)'], ['Mercury', '수성(辰星)'], ['Venus', '금성(太白)'], ['Mars', '화성(熒惑)'], ['Jupiter', '목성(歲星)'], ['Saturn', '토성(鎭星)']];
    const T = (time.tt) / 36525;
    const epsDeg = 23.4392911 - 0.0130042 * T;
    const stars = su28Stars(A, time, yr);
    const suOf = (lon, lat) => su28Of(eclToRa(lon, lat, epsDeg), stars).label;
    list.forEach(([b, n]) => {
      const [l0, lat] = eclOf(b); const lon = mod(l0, 360);
      res.bodies.push({ name: n, lon, sign: SIGNS[Math.floor(lon / 30)], deg: lon % 30, su: suOf(lon, lat) });
    });
    const node = mod(125.04452 - 1934.136261 * T, 360);            // 달 평균 승교점 황경 (Meeus, Astronomical Algorithms 47장)
    const apogee = mod(83.3532465 + 4069.0137287 * T + 180, 360); // 평균 근지점 + 180° (같은 책 47장)
    res.yu = [
      // 명리가(星命家) 관례: 나후=강교점(交初), 계도=승교점(交中). 청 신법(탕약망)은 반대 — 鈕衛星(2010), 黃一農(1993)
      { name: '나후(羅睺·달 강교점)', lon: mod(node + 180, 360) }, { name: '계도(計都·달 승교점)', lon: node },
      { name: '월패(月孛·달 평균 원지점)', lon: apogee }
    ].map(x => ({ ...x, sign: SIGNS[Math.floor(x.lon / 30)], deg: x.lon % 30, su: suOf(x.lon, 0) }));
    // 명궁(상승점)
    const gast = A.SiderealTime(time);
    const ramc = mod((gast + city.lon / 15) * 15, 360) * Math.PI / 180;
    const eps = epsDeg * D2R;
    const phi = city.lat * Math.PI / 180;
    const asc = mod(Math.atan2(Math.cos(ramc), -(Math.sin(ramc) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps))) * 180 / Math.PI, 360);
    res.asc = { lon: asc, sign: SIGNS[Math.floor(asc / 30)], deg: asc % 30, su: suOf(asc, 0) };
    res.available = true;
    return res;
  }

  // ================= 토정비결·당사주 =================
  // 당사주 12성: 한국민족문화대백과사전 「당사주」(권오호 집필; 참고 『唐四柱要覽』) — 子에 天貴를 붙여 순서대로
  //  天貴·天厄·天權·天破·天奸·天文·天福·天驛·天孤·天刃·天藝·天壽. 길성 7(귀·복·권·간·문·예·수), 흉성 5(액·파·역·고·인).
  //  생년 → 초년, 생년 자리에서 생월 수만큼 → 중년, 거기서 생일 수만큼 → 말년, 거기서 생시까지 → 평생.
  const DANG = [['천귀성', '天貴', '길'], ['천액성', '天厄', '흉'], ['천권성', '天權', '길'], ['천파성', '天破', '흉'], ['천간성', '天奸', '길'], ['천문성', '天文', '길'], ['천복성', '天福', '길'], ['천역성', '天驛', '흉'], ['천고성', '天孤', '흉'], ['천인성', '天刃', '흉'], ['천예성', '天藝', '길'], ['천수성', '天壽', '길']];
  // 작괘법: 한국민족문화대백과사전 「토정비결」. 年數·月數·日數는 60갑자 조견표(vendor/tojeong-data.js)
  function tojeong(lunarBirth, targetYear, hourBranch, timeKnown) {
    const out = { available: false };
    const TD = root.TojeongData || (typeof require === 'function' ? (() => { try { return require('../vendor/tojeong-data.js'); } catch (e) { return null; } })() : null);
    if (!TD) return out;
    const num = (st, br) => TD.TABLE[idx60(st, br)];
    const tYs = mod(targetYear - 4, 10), tYb = mod(targetYear - 4, 12);
    const age = targetYear - lunarBirth.y + 1;                        // 설날 기준 세는나이
    const yearNum = num(tYs, tYb)[0];                                  // 당년 태세의 年數
    const sang = mod(age + yearNum, 8) || 8;
    const lm = lunarBirth.m, ld = lunarBirth.d;
    const mb = (lm + 1) % 12;                                          // 음력 1월 = 寅월
    const ms = mod([2, 4, 6, 8, 0][tYs % 5] + mod(mb - 2, 12), 10);     // 연상기월(年上起月)
    const monthNum = num(ms, mb)[1];                                   // 당년 생월 월건의 月數
    const days = SE.lunarToSolar(targetYear, lm, 30, false) ? 30 : 29; // 당년 생월이 큰달·작은달
    const jung = mod(days + monthNum, 6) || 6;
    const dUse = Math.min(ld, days);
    const sd = SE.lunarToSolar(targetYear, lm, dUse, false);
    if (sd) {
      const dp = SE.dayPillar(sd.y, sd.m, sd.d);
      const dayNum = num(dp.stem, dp.branch)[2];                       // 당년 생일 일진의 日數
      const ha = mod(ld + dayNum, 3) || 3;
      const code = `${sang}${jung}${ha}`;
      Object.assign(out, {
        available: true, targetYear, age, yearNum, monthNum, dayNum, days, sang, jung, ha, code,
        verse: TD.VERSE[code], meaning: TD.MEAN && TD.MEAN[code],
        detail: `상괘: 나이 ${age} + ${targetYear}년(${gz(tYs, tYb)}) 年數 ${yearNum} = ${age + yearNum} → ÷8 나머지 ${sang} · ` +
          `중괘: 음력 ${lm}월 ${days}일(${days === 30 ? '큰달' : '작은달'}) + 월건 ${gz(ms, mb)} 月數 ${monthNum} = ${days + monthNum} → ÷6 나머지 ${jung} · ` +
          `하괘: 생일 ${ld} + 일진 ${gz(dp.stem, dp.branch)}${dUse !== ld ? `(그해 그달은 ${days}일까지라 ${dUse}일 일진)` : ''} 日數 ${dayNum} = ${ld + dayNum} → ÷3 나머지 ${ha}`
      });
    }
    out.leapNote = lunarBirth.leap ? `윤${lm}월생 — 토정비결·당사주 모두 윤달 규정이 원문에 없어 본달 ${lm}월로 셈` : '';
    const yb = mod(lunarBirth.y - 4, 12);
    const p1 = yb, p2 = mod(p1 + lm - 1, 12), p3 = mod(p2 + ld - 1, 12), p4 = mod(p3 + hourBranch, 12);
    out.dang = [['초년(年)', p1], ['중년(月)', p2], ['말년(日)', p3]].concat(timeKnown ? [['평생(時)', p4]] : [])
      .map(([lab, p]) => ({ lab, star: DANG[p][0], h: DANG[p][1], good: DANG[p][2] === '길', desc: DANG[p][2] === '길' ? '길성(吉星)' : '흉성(凶星)' }));
    return out;
  }

  // ================= 종합 =================
  function divinationMoment(state, natal) {
    if (state.divTime !== 'now' && !state.timeUnknown) return natal;
    const now = new Date();
    const p = (n) => String(n).padStart(2, '0');
    // 질문 장소의 현지 시각으로 넘긴다 (compute가 그 도시 시간대로 해석함)
    const tz = (SE.CITIES[state.queryCity] || SE.CITIES.seoul).tz;
    const k = new Date(now.getTime() + SE._internal.tzOffsetMin(now.getTime(), tz) * 60000);
    const r = SE.compute({
      date: `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())}`, time: `${p(k.getUTCHours())}:${p(k.getUTCMinutes())}`,
      calType: 'solar', city: state.queryCity || 'seoul', useSolarTime: state.useSolarTime, ziMode: state.ziMode, gender: state.gender
    });
    return r.ok ? r : natal;
  }

  function computeAll(natal, state) {
    const an = analyzeSaju(natal, { timeUnknown: state.timeUnknown });
    const mo = divinationMoment(state, natal);
    const momentLunar = mo.lunar || natal.lunar;
    const hb = mo === natal && state.timeUnknown ? 6 : mo.hour.branch;
    const targetYear = Number(String(state.targetDate || '').split('-')[0]) || new Date().getFullYear();
    const mh = meihua(momentLunar, hb);
    const ctx = { dayStem: mo.day.stem, dayBranch: mo.day.branch, monthBranch: mo.month.branch };
    const coinLines = state.coinCast && state.coinCast.lines;
    const lyLines = coinLines || mh.lines;
    const lyMoving = coinLines ? state.coinCast.moving : [mh.moving];
    const ly = liuyao(lyLines, lyMoving, ctx);
    const city = SE.CITIES[state.birthCity] || SE.CITIES.seoul;
    const qcity = SE.CITIES[state.queryCity] || city;
    return {
      an, moment: mo, momentIsNow: mo !== natal,
      ninestar: nineStar(natal, targetYear),
      ichin: mh,
      liuyao: ly, liuyaoJudge: liuyaoJudge(ly, state.qaDomain || 'wealth', state.gender, ctx),
      qimen: qimen(mo, state.qmMethod),
      liuren: liuren(mo, mo === natal ? city : qcity),
      ziwei: state.timeUnknown ? null : ziwei(natal.lunar, natal.hour.branch, state.gender, targetYear, state.zwMethod),
      astro: astro(mo === natal ? natal : mo, natal.lunar, mo === natal ? city : qcity),
      tojeong: tojeong(natal.lunar, targetYear, natal.hour.branch, !state.timeUnknown),
      taiyi: (() => { const ty = taiyiYearOf(state.targetDate); return { ...taiyi(ty.year, ty.start), month: taiyiMonth(state.targetDate) }; })(),
      targetYear
    };
  }

  return {
    analyzeSaju, scorePeriod, shinsal, shinsalExtra, relations, nayin, johu, taiyi, _taiyiCore: taiyiCore, taiyiYearOf, taiyiMonth, nineStar, meihua, liuyao, liuyaoJudge, qimen, liuren, ziwei, astro, tojeong, computeAll,
    hexOf, hexOfLines, TRI, HEX, ROLE, EL, ELH, idx60, yearStarOf, findPalace, DIR8
  };
});

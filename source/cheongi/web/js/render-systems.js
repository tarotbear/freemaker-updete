/*
 * 천기희경 체계별 화면 출력 (Systems 계산 결과 → HTML)
 */
(function (root) {
  'use strict';
  const S = root.Systems;
  const SH = '甲乙丙丁戊己庚辛壬癸';
  const BH = '子丑寅卯辰巳午未申酉戌亥';
  const BK = '자축인묘진사오미신유술해';
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const card = (inner, tone) => `<div class="p-4 rounded-xl border ${tone || 'bg-stone-50 border-stone-200'} space-y-2 text-xs leading-relaxed">${inner}</div>`;
  const chip = (label, value, tone) => `<div class="bg-white p-3 rounded-lg border ${tone || 'border-stone-200'}"><span class="text-[10px] text-stone-400 block">${label}</span><span class="font-bold text-stone-800">${value}</span></div>`;
  const note = (t) => `<p class="text-[10px] text-stone-400 leading-relaxed">※ ${t}</p>`;
  const momentLabel = (res) => res.momentIsNow ? '지금(질문 시각)' : '출생 시각';

  function lineHTML(lines, moving, color) {
    let h = '<div class="py-2 space-y-1.5 flex flex-col items-center">';
    for (let i = 5; i >= 0; i--) {
      const mv = Array.isArray(moving) ? moving.includes(i) : moving === i;
      const c = mv ? 'bg-rose-500' : color;
      const mark = mv ? `<span class="absolute -right-4 -top-1.5 text-[10px] text-rose-600 font-bold">${lines[i] ? '○' : '×'}</span>` : '';
      h += lines[i]
        ? `<div class="w-24 h-2 ${c} rounded-sm relative">${mark}</div>`
        : `<div class="w-24 h-2 flex justify-between relative"><div class="w-11 h-2 ${c} rounded-sm"></div><div class="w-11 h-2 ${c} rounded-sm"></div>${mark}</div>`;
    }
    return h + '</div>';
  }

  // ---------------- 자미두수 ----------------
  function renderZiwei(res) {
    const grid = document.getElementById('ziweiGrid');
    const Z = res.ziwei;
    if (!Z) {
      document.getElementById('zwMainStar').innerText = '출생 시간을 모르면 명궁을 정할 수 없습니다';
      document.getElementById('zwGuk').innerText = '-';
      document.getElementById('zwShinGung').innerText = '-';
      document.getElementById('zwBegTitle').innerText = '⏳ 자미두수는 태어난 시(時)가 꼭 필요합니다';
      document.getElementById('zwBegDesc').innerText = '정보입력에서 시간을 입력하면 14주성 명반이 표시됩니다.';
      ['zwScore1', 'zwScore2', 'zwScore3', 'zwScore4'].forEach(id => { document.getElementById(id).innerText = '-'; });
      if (grid) grid.innerHTML = '';
      return;
    }
    const info = Z.ZW_STAR_INFO;
    const mm = Z.mingMain;
    document.getElementById('zwMainStar').innerText = `${mm.map(n => `${n}(${info[n][0]})`).join('·')}${Z.borrowed ? ' — 명궁 공궁, 천이궁 별을 빌려 봄' : ''}`;
    document.getElementById('zwGuk').innerText = Z.gukName;
    document.getElementById('zwShinGung').innerText = `${Z.shenPalace} · 명주 ${Z.mingzhu} · 신주 ${Z.shenzhu}`;
    document.getElementById('zwBegTitle').innerText = `👑 명궁 ${BH[Z.ming]}궁: ${mm.join('·')}${Z.borrowed ? ' (차성)' : ''}`;
    document.getElementById('zwBegDesc').innerText = mm.map(n => info[n][1]).join(' ') + '\n' + mm.map(n => `『紫微斗數全書』 諸星問答: 「${info[n][3]}」`).join('\n') + (Z.leapNote ? `\n(${Z.leapNote})` : '') + (Z.xiaoxian ? `\n${Z.targetYear}년(${Z.xiaoxian.age}세): 대한 ${Z.curDaxian || '-'} · 소한 ${Z.xiaoxian.palace}(${BK[Z.xiaoxian.branch]})` : '');
    const pal = (name) => Z.palaces.find(p => p.name === name);
    const mainTxt = (p) => { const m = Z.mainOf(p); return m.length ? m.map(n => info[n][2]).join('·') : `공궁(대궁 ${Z.mainOf(Z.palaces[(p.i + 6) % 12]).join('·')})`; };
    document.getElementById('zwScore1').innerText = `명궁: ${mm.map(n => info[n][2]).join('·')}`;
    document.getElementById('zwScore2').innerText = `재백: ${mainTxt(pal('재백궁'))}`;
    document.getElementById('zwScore3').innerText = `관록: ${mainTxt(pal('관록궁'))}`;
    document.getElementById('zwScore4').innerText = Z.huaPalace['화록'] ? `화록 → ${Z.huaPalace['화록'].palace}` : '-';
    if (!grid) return;
    const huaTone = { '화록': 'bg-emerald-100 text-emerald-800 border-emerald-300', '화권': 'bg-amber-100 text-amber-800 border-amber-300', '화과': 'bg-indigo-100 text-indigo-800 border-indigo-300', '화기': 'bg-rose-100 text-rose-800 border-rose-300' };
    const sanfang = [0, 4, 6, 8];
    grid.innerHTML = Z.palaces.map(p => {
      const isMing = p.i === 0;
      const stars = p.stars.map(s => {
        const tone = s.kind === 'main' ? 'font-bold text-stone-900' : s.kind === 'bad' ? 'text-rose-600' : s.kind === 'minor' ? 'text-[10px] text-stone-500' : s.kind === 'minorBad' ? 'text-[10px] text-rose-400' : 'text-indigo-700';
        return `<span class="${tone}">${s.name}${s.hua ? `<span class="ml-0.5 text-[9px] px-1 rounded border ${huaTone[s.hua]}">${s.hua.slice(1)}</span>` : ''}</span>`;
      }).join(' ');
      return `<div class="p-2.5 rounded-xl border text-left flex flex-col justify-between min-h-[6rem] ${isMing ? 'bg-indigo-50/80 border-indigo-400 shadow-sm' : sanfang.includes(p.i) ? 'bg-amber-50/40 border-amber-300/80' : 'bg-stone-50/70 border-stone-200'}">
        <div class="flex items-center justify-between"><span class="text-[11px] font-bold ${isMing ? 'text-indigo-900' : 'text-stone-600'}">${p.name}${p.isShen ? '·신' : ''}</span><span class="text-[10px] text-stone-500 font-serif-kr font-bold">${SH[p.stem]}${BH[p.branch]}</span></div>
        <div class="my-1 flex flex-wrap gap-1 text-[11px] leading-snug">${stars || '<span class="text-stone-300">공궁</span>'}</div>
        <div class="text-[10px] text-stone-400">${p.boshi} · ${p.changsheng}${p.isDoujun ? ' · <span class="text-amber-700 font-bold">두군</span>' : ''}<br>대한 ${p.daxian[0]}~${p.daxian[1]}세</div>
      </div>`;
    }).join('') + `<div class="col-span-full flex gap-2">${['quanshu', 'modern'].map(k => `<button type="button" data-action="zw-${k}" class="flex-1 px-2 py-1.5 rounded-lg text-xs font-bold border ${Z.method === k ? 'bg-indigo-700 text-white border-indigo-700' : 'bg-white text-stone-600 border-stone-200'}">${k === 'quanshu' ? '『紫微斗數全書』 원문' : '현대 통행(『全集』 계열)'}</button>`).join('')}</div><div class="col-span-full">${note(`${Z.method === 'modern' ? '현대 통행법: 첫 대한을 명궁에서 시작하고, 장생12신은 양남음녀 순행·음남양녀 역행, 壬년 화과는 좌보입니다(『紫微斗數全集』 계열, 오늘날 대부분의 명반 프로그램과 같음). ' : '『全書』 원문법: 「陽男陰女從命前一宮起順行(是父母宮)」이라 첫 대한이 부모궁·형제궁에서 시작하고, 장생12신은 「男命順數 女命逆數」, 壬년 화과는 천부입니다. 오늘날 명반 프로그램 대부분은 현대 통행법을 쓰므로 위 버튼으로 바꿔 볼 수 있습니다. '}해신은 두 방식 모두 『全書』 「解神從戌上起子 逆數至當生年太歲」(연해)입니다. 음력 ${Z.lunarUsed.m}월 ${Z.lunarUsed.d}일 ${BK[Z.palaces[0].branch]}궁 명궁 · ${Z.yearGz}년 사화 · 대한 ${Z.forward ? '순행' : '역행'}. 14주성·보좌성·녹존·경양·타라·지공·지겁·화성·영성·천상(天傷)·천사(天使)와 생년 사화, 작은 글씨로 잡요(천마·천형·천요·삼태·팔좌·천곡·천허·용지·봉각·태보·봉고·홍란·천희·해신·절공·순공), 각 궁 아래에 박사 12신·장생 12신과 그해의 두군(斗君, 유년 정월이 드는 궁)을 표시합니다. 안성법·사화·대한·소한은 모두 『紫微斗數全書』 卷二 안성결을 따릅니다(윤달생은 다음 달로 안성, 壬년 화과는 천부 — 『全集』 계열은 좌보). 대한은 安大限訣 「陽男陰女從命前一宮起順行 陰男陽女從命後一宮起逆行」대로 명궁 앞뒤 한 궁(부모궁·형제궁)에서 오행국 수의 나이로 시작합니다(『全集』 계열·현대 통행법은 명궁에서 시작). 화성·영성은 安火鈴二星訣의 기점에서 子시부터 생시까지 세는데, 세는 방향이 노래에 없어 둘 다 순행으로 했습니다.${Z.xiaoxian ? ` ${Z.targetYear}년(${Z.xiaoxian.age}세) 소한은 ${Z.xiaoxian.palace}, 대한은 ${Z.curDaxian || '-'}입니다.` : ''}`)}</div>`;
  }

  // ---------------- 주역·매화 ----------------
  function renderIchin(res) {
    const M = res.ichin;
    document.getElementById('ichinName').innerText = `${M.ben.name} — 제${M.ben.num}괘`;
    document.getElementById('ichinBadge').innerText = `${momentLabel(res)} 기준 · 동효 ${M.moving + 1}효 · ${M.tiyong.k}`;
    document.getElementById('ichinBegTitle').innerText = `${M.TRI[M.ben.upper].img} 위에 ${M.TRI[M.ben.lower].img}: ${M.ben.meaning}`;
    document.getElementById('ichinBegDesc').innerText = `${M.tiyong.t} 결과로 가는 변괘는 ${M.bian.name}입니다. ${M.bian.meaning}` + (M.ben.ci ? `\n\n『周易』 ${M.ben.hanja} 卦辭: 「${M.ben.ci}」\n동효 爻辭: 「${M.ben.yao[M.moving]}」` : '');
    const doEl = document.getElementById('ichinActionDo');
    const dontEl = document.getElementById('ichinActionDont');
    if (doEl) doEl.innerText = M.ben.xiang ? `『象傳』 「${M.ben.xiang}」 — ${M.ben.advice}` : M.ben.advice;
    if (dontEl) dontEl.innerText = `체용(『梅花易數』 體用生剋): ${M.tiyong.t}`;
    const grid = document.getElementById('ichinHexGrid');
    if (grid) {
      grid.innerHTML = `
        <div class="bg-amber-50/40 p-4 rounded-xl border border-amber-200 text-center space-y-2"><span class="text-xs font-bold text-amber-800 block">본괘 — 현재 상황</span>${lineHTML(M.lines, M.moving, 'bg-amber-600')}<span class="text-xs text-stone-700 font-serif-kr font-bold block">${M.ben.name}</span><span class="text-[11px] text-stone-500 block">제${M.moving + 1}효 동</span></div>
        <div class="bg-stone-50 p-4 rounded-xl border border-stone-200 text-center space-y-2"><span class="text-xs font-bold text-stone-700 block">호괘 — 중간 과정</span>${lineHTML(M.huLines, -1, 'bg-stone-600')}<span class="text-xs text-stone-700 font-serif-kr font-bold block">${M.hu.name}</span><span class="text-[11px] text-stone-500 block">${M.hu.meaning}</span></div>
        <div class="bg-emerald-50/40 p-4 rounded-xl border border-emerald-200 text-center space-y-2"><span class="text-xs font-bold text-emerald-800 block">변괘 — 결과</span>${lineHTML(M.bianLines, -1, 'bg-emerald-600')}<span class="text-xs text-stone-700 font-serif-kr font-bold block">${M.bian.name}</span><span class="text-[11px] text-stone-500 block">${M.bian.meaning}</span></div>`;
    }
    const exp = document.getElementById('ichinExpertAnalysis');
    if (exp) {
      const T = M.TRI;
      exp.innerText = `[작괘] ${M.method}. [체용] 동효가 ${M.tiIsUpper ? '하괘' : '상괘'}에 있으므로 ${M.tiIsUpper ? '상괘' : '하괘'} ${T[M.ti].h}(${['木', '火', '土', '金', '水'][T[M.ti].el]})가 체, ${T[M.yo].h}(${['木', '火', '土', '金', '水'][T[M.yo].el]})가 용입니다. ${M.tiyong.t} 변괘에서는 체와 변괘 용의 관계가 '${M.bianOutlook}'이 됩니다. [근거] 『梅花易數』 연월일시 기괘: 「年月日之數為上卦, 年月日加時之數為下卦, 合年月日時之數以六除之, 餘為動爻」(연·시는 子=1부터).`;
    }
    const btn = document.getElementById('btnRerollHexagram');
    if (btn) btn.innerText = res.momentIsNow ? '🔄 지금 시각으로 다시 득괘' : '🕒 지금 시각으로 득괘';
  }

  // ---------------- 동적 체계 ----------------
  const META = {
    qimen: ['제왕 삼식(三式) · 시간과 방위', '기문둔갑 (奇門遁甲) — 시가기문 포국', '절기·원(元)·시진으로 국(局)을 세우고 구궁에 삼기육의·구성·팔문·팔신을 배치하고 「煙波釣叟歌」의 격국을 판정합니다 (치윤법 기본)'],
    liuren: ['제왕 삼식(三式) · 사건의 흐름', '대육임 (大六壬) — 천지반·사과삼전', '월장을 점시에 올려 천지반을 세우고 사과(四課)에서 삼전(三傳)을 뽑아 일의 시작·과정·결과를 봅니다'],
    taiyi: ['제왕 삼식(三式)', '태을신수 (太乙神數)', '국가·시대 단위의 운을 보는 체계'],
    halak: ['주역 상수역학', '하락이수 (河洛理數)', '사주 간지를 하도·낙서 수로 바꿔 평생 괘를 얻는 체계'],
    liuyao: ['주역 상수역학 · 점단', '육효 납갑 (六爻納甲) — 팔궁·세응·육친·육신', '괘의 여섯 효에 납갑 간지를 붙여 용신(用神)의 왕쇠로 성패를 판단합니다'],
    ninestar: ['구궁 수리 · 방위', '구성기학 (九星氣學) — 본명성·월명성·길방', '입춘 기준 본명성과 해당 연도의 연반(年盤)으로 흉방을 피하고 길방을 찾습니다'],
    astro: ['동양 천문 점성', '칠정사여·숙요 (七政四餘·宿曜)', '출생 순간의 실제 해·달·오행성 위치와 달의 숙(宿)을 계산합니다'],
    tojeong: ['민속 수리', '토정비결·당사주 (土亭秘訣·唐四柱)', '태세·월건·일진수로 한 해의 괘를 짓고, 당사주 12성으로 시기별 흐름을 봅니다'],
    all: ['종합', '통합 희경 — 체계별 결과 한눈에 보기', '같은 출생 정보로 계산한 각 체계의 핵심 결과입니다']
  };

  function qimenHTML(res, beginner) {
    const Q = res.qimen;
    const my = Q.palaces[Q.myPalace];
    const doorName = (p) => p.door ? Q.QM_DOOR[p.door] : '-';
    const myDoor = my && my.door ? my.door : null;
    const begin = card(`
      <h4 class="text-sm font-bold text-amber-900">🧭 일간이 떨어진 궁: ${my ? my.name : '-'} — ${myDoor ? doorName(my) : ''} · ${my && my.star ? Q.QM_STAR[my.star] + '성' : ''} · ${my && my.god ? my.god : ''}</h4>
      <p>${momentLabel(res)}의 기문국은 <strong>${Q.term} ${Q.yuan} ${Q.yang ? '양둔' : '음둔'} ${Q.juNum}국</strong>입니다. 나를 뜻하는 일간이 머문 궁의 문은 <strong>${myDoor ? doorName(my) + '(' + Q.QM_DOOR_MEAN[myDoor] + ')' : '-'}</strong>${my && my.god ? `, 신장은 <strong>${my.god}(${Q.QM_GOD_MEAN[my.god]})</strong>` : ''}입니다. ${myDoor && Q.QM_DOOR_GOOD[myDoor] >= 2 ? '길문이 함께하니 적극적으로 움직여도 좋습니다.' : myDoor && Q.QM_DOOR_GOOD[myDoor] < 0 ? '사문이 걸려 있어 무리한 추진보다 방어와 점검이 우선입니다.' : '평범한 문이니 준비한 만큼 결과가 나옵니다.'}</p>
      ${(() => { const G = Q.patterns.filter(x => x.good > 0), B = Q.patterns.filter(x => x.good < 0), mine = Q.patterns.filter(x => x.p === Q.myPalace && x.good !== 0);
        return `<p class="text-[12px]">「煙波釣叟歌」 격국: 길격 <strong class="text-emerald-700">${G.length}</strong> · 흉격 <strong class="text-rose-600">${B.length}</strong>${G.length ? ` (길: ${[...new Set(G.map(x => x.n))].join('·')})` : ''}${B.length ? ` (흉: ${[...new Set(B.map(x => x.n))].join('·')})` : ''}.${mine.length ? ` 일간 궁에는 <strong>${mine.map(x => x.n).join('·')}</strong>이 걸려 있습니다.` : ''}</p>`; })()}
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">${chip('길한 방향(개·휴·생문)', Q.goodDirs.length ? Q.goodDirs.map(g => `${g.dir}(${g.door})`).join(', ') : '없음', 'border-amber-200')}${chip('직부(값하는 별)', Q.zhifu, 'border-amber-200')}${chip('직사(값하는 문)', Q.zhishi, 'border-amber-200')}</div>`, 'bg-amber-50/70 border-amber-200');
    const order = [4, 9, 2, 3, 5, 7, 8, 1, 6];
    const grid = '<div class="grid grid-cols-3 gap-2 text-xs">' + order.map(p => {
      const x = Q.palaces[p];
      if (x.center) return `<div class="p-2.5 rounded-xl border bg-stone-100 border-stone-200 text-center"><div class="font-bold text-stone-600">${x.name}</div><div class="font-serif-kr text-stone-700">지반 ${SH[x.earth]}</div><div class="text-[10px] text-stone-400">곤2궁에 기궁</div></div>`;
      const good = Q.QM_DOOR_GOOD[x.door];
      return `<div class="p-2.5 rounded-xl border ${p === Q.myPalace ? 'bg-amber-50 border-amber-400 shadow-sm' : 'bg-stone-50 border-stone-200'} space-y-0.5">
        <div class="flex justify-between"><span class="font-bold text-stone-700">${x.name}</span><span class="font-serif-kr text-[11px]">${x.heaven.map(s => SH[s]).join('')}/${SH[x.earth]}</span></div>
        <div class="text-[11px] text-indigo-800 font-semibold">${Q.QM_STAR[x.star]}<span class="text-[9px] text-stone-400">(${Q.QM_STAR_GRADE[x.star]}·${Q.starWang[p]})</span> · ${x.god}</div>
        <div class="text-[11px] font-bold ${good >= 2 ? 'text-emerald-700' : good < 0 ? 'text-rose-600' : 'text-stone-600'}">${Q.QM_DOOR[x.door]}</div></div>`;
    }).join('') + '</div>';
    const mtab = (key, label) => `<button type="button" data-action="qm-${key}" class="flex-1 px-2 py-1.5 rounded-lg text-xs font-bold border ${Q.method === key ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-stone-600 border-stone-200'}">${label}</button>`;
    const zrTxt = Q.zr ? `${Q.zr.kind}${Q.zr.run ? '(大雪·芒種 三元 거듭 씀)' : Q.zr.diff ? ` — 상원 부두가 실제 ${Q.term} 절입보다 ${Math.abs(Q.zr.diff)}일 ${Q.zr.diff < 0 ? '앞섬' : '늦음'}` : ''}` : '실제 절입 시각 기준';
    const expert = `<div class="flex gap-2 mb-2">${mtab('zhirun', '치윤법(置閏) — 協紀辨方書')}${mtab('chaibu', '탁보법(拆補)')}</div><div class="text-[11px] text-stone-500 mb-1">국 정하기: ${zrTxt}${Q.term !== Q.realTerm ? ` · 실제 절기는 ${Q.realTerm}` : ''}</div>` +
      `<div class="text-xs text-stone-600 mb-2">${Q.term} ${Q.yuan} · ${Q.yang ? '양둔' : '음둔'} ${Q.juNum}국 · 시순 ${Q.xun} · 직부 ${Q.zhifu} · 직사 ${Q.zhishi} · 칸 표기: 천반간/지반간 · 별 옆은 등급·왕상</div>` + grid + qmPatternsHTML(Q) +
      note('팔문·구성의 길흉은 「煙波釣叟歌」(『欽定協紀辨方書』 권35 수록)를 따릅니다: 開·休·生은 길문, 傷(사냥)·杜(숨기)·景(글 올리기)·驚(송사)은 쓰임이 정해진 문, 死는 조문·형 집행에만 씁니다. 구성은 輔·禽·心 상길, 衝·任 소길, 蓬·芮 대흉, 英·柱 소흉입니다. ' + '국수는 「陽遁歌·陰遁歌」(『欽定協紀辨方書』 권35, 『易學象數論』 「遁甲發凡」)와 24절기 전부 일치하며, 부두(甲·己일)의 지지로 상·중·하원(子午卯酉 상원·寅申巳亥 중원·辰戌丑未 하원)을, 중5궁은 「禽宿無門坤上遊」에 따라 곤2궁에 기궁합니다. 기본은 치윤법(置閏法)입니다: 『欽定協紀辨方書』 권35 「正授之後爲超神 超神之後爲置閏 置閏之後爲接氣」, 「置閏必在二至之前」에 따라 동지·하지에서만 윤국을 두고, 실제 절기(定氣)는 「當以遠近爲斷」으로 앞뒤 상원 부두 중 가까운 쪽을 택합니다. 같은 책은 탁보법(拆補法)을 「不可從」이라 했으나 현대에 널리 쓰여 선택지로 남겨 둡니다. 두 절기 사이를 15일씩 세므로 실제 절입과의 차이가 동지·하지 사이에서 최대 12일까지 벌어질 수 있습니다(원문의 「超不過十」은 平氣 기준). 격국은 같은 노래에 성립 조건이 적힌 것만 셉니다: 복음·반음, 육의격형, 삼기입묘(丙丁은 戌=건6궁, 乙은 곤2궁), 시간입묘, 오불우시, 삼기득사, 기문상합·삼반, 천둔·지둔·인둔, 태백입형·형입태백, 패·비패, 복간·비간, 천을복궁·비궁, 대격·형격·상격·기격, 등사요교·주작투강·청룡도주·백호창광, 비조질혈·청룡회수(「甲」은 같은 권 「戊同甲子」에 따라 戊로 셈), 문박(문의 오행이 궁을 극함). 구성 왕상은 노래의 「與我同行即爲相 我生之月誠爲旺 廢於父母休於財 囚於鬼」를 월지 오행에 적용한 것으로, 흔히 쓰는 왕상휴수사와 배정이 다릅니다. 「玉女守門」·「天網四張」·「甲日那堪得未時」는 원문만으로 조건이 분명하지 않아 넣지 않았습니다. 다른 기문서와도 대조했습니다: 청대 칙찬 『奇門寶鑑御定』의 문박 목록(開門臨三四宮…)과 삼기입묘(乙二宮·丙丁六宮)는 앱과 같고, 『奇門遁甲統宗』·『奇門旨歸』가 丁을 艮宮에 두는 이설, 『寶鑑』이 고친 시간입묘(戊辰·壬辰·己未·癸未·辛丑), 육의격형을 직부의 儀만으로 보는 『統宗』의 좁은 해석은 「참고」로 함께 표시합니다.');
    return beginner ? begin : expert;
  }

  function qmPatternsHTML(Q) {
    const pn = (p) => p ? Q.palaces[p].name.replace(/\(.*\)/, '') : '판 전체';
    const row = (x) => `<div class="flex gap-2 items-start bg-white rounded border ${x.good > 0 ? 'border-emerald-200' : x.good < 0 ? 'border-rose-200' : 'border-stone-200'} px-2 py-1"><span class="shrink-0 font-bold ${x.good > 0 ? 'text-emerald-700' : x.good < 0 ? 'text-rose-600' : 'text-stone-600'}">${x.good > 0 ? '길' : x.good < 0 ? '흉' : '참고'}</span><span><b>${x.n}</b> <span class="font-serif-kr">${x.h}</span> · ${pn(x.p)}<br><span class="font-serif-kr text-stone-500">「${x.src}」</span></span></div>`;
    const sorted = Q.patterns.slice().sort((a, b) => b.good - a.good);
    const ji = Q.info.ji;
    return `<div class="mt-3 space-y-1 text-[11px]"><span class="font-bold text-stone-700 block">【격국】 ${Q.patterns.length ? '' : '원문에 적힌 격이 하나도 성립하지 않습니다.'}</span>${sorted.map(row).join('')}
      <div class="bg-stone-50 rounded border border-stone-200 px-2 py-1">직부(천을)가 ${pn(ji.from)}에 있으니 맞은편 ${pn(ji.to)}을 칩니다 <span class="font-serif-kr text-stone-500">「${ji.src}」</span>. 지금은 ${Q.info.host.yangHour ? '양시(甲~戊)라 삼기를 만나면 객(먼저 움직이는 쪽)이 유리' : '음시(己~癸)라 삼기를 만나면 주(기다리는 쪽)가 유리'}합니다 <span class="font-serif-kr text-stone-500">「${Q.info.host.src}」</span>.</div></div>`;
  }

  function liurenHTML(res, beginner) {
    const L = res.liuren;
    const step = ['발단(초전)', '과정(중전)', '결과(말전)'];
    const begin = card(`
      <h4 class="text-sm font-bold text-indigo-900">🔮 일의 3단계: ${L.chuan.map(c => `${c.gz}(${c.gen})`).join(' → ')}</h4>
      <p>${momentLabel(res)} 기준으로 세운 과는 <strong>${L.method}</strong>입니다. 처음엔 <strong>${L.chuan[0].gen}</strong>(${L.GEN_MEAN[L.chuan[0].gen]})의 기운으로 시작해, 중간에 <strong>${L.chuan[1].gen}</strong>(${L.GEN_MEAN[L.chuan[1].gen]}), 마지막엔 <strong>${L.chuan[2].gen}</strong>(${L.GEN_MEAN[L.chuan[2].gen]})로 마무리되는 흐름입니다.</p>
      <div class="grid grid-cols-3 gap-2 text-center pt-1">${L.chuan.map((c, i) => `<div class="bg-white p-2.5 rounded-xl border border-indigo-200"><span class="text-[10px] text-stone-400 block">${step[i]}</span><span class="text-base font-serif-kr font-bold text-indigo-800">${c.gz}</span><span class="block text-[10px] text-stone-500">${c.gen} · ${c.rel}</span></div>`).join('')}</div>`, 'bg-indigo-50/70 border-indigo-200');
    const plate = '<div class="grid grid-cols-6 gap-1 text-center font-serif-kr text-[11px]">' + L.plate.map(p => `<div class="bg-white rounded border border-stone-200 py-1"><div class="text-indigo-700 font-bold">${BH[p.heaven]}</div><div class="text-stone-400">${BH[p.earth]}</div><div class="font-sans text-[9px] text-stone-500">${p.gen}</div></div>`).join('') + '</div>';
    const expert = `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        ${card(`<span class="font-bold text-stone-800 block">【사과】 월장 ${L.jiangName} · 점시 ${BH[L.hour]} · ${L.termName} 이후</span>
          <div class="grid grid-cols-4 gap-2 text-center font-serif-kr">${L.ke.slice().reverse().map(k => `<div class="bg-white p-2 rounded-lg border border-stone-200"><span class="text-[10px] font-sans text-stone-400 block">제${k.n}과</span><span class="text-[10px] font-sans text-indigo-700">${k.gen}</span><span class="block text-base font-bold">${k.upper}</span><span class="block text-stone-500">${k.lower}</span></div>`).join('')}</div>`)}
        ${card(`<span class="font-bold text-stone-800 block">【삼전】 ${L.method}</span>${L.chuan.map((c, i) => `<div class="flex justify-between bg-white px-3 py-1.5 rounded border border-stone-200"><span>${step[i]}</span><span class="font-bold text-indigo-800">${c.gz} · ${c.gen} · ${c.rel}</span></div>`).join('')}<span class="text-[10px] text-stone-500 block">귀인 ${L.guiren} (${L.isDay ? '주귀' : '야귀'}) · ${L.dir} · ${L.dn.rise ? `${L.dn.place} 일출 ${L.dn.rise} · 일몰 ${L.dn.set}` : L.dn.rule}</span>`)}
      </div>
      <div class="mt-3 space-y-1 text-[11px]">${L.chuan.map((c, i) => `<p class="bg-white rounded border border-stone-200 px-2 py-1"><b>${step[i]} ${c.gen}(${L.GEN_SRC[c.gen][0]})</b> — <span class="font-serif-kr">「${L.GEN_SRC[c.gen][1]}」</span> <span class="text-stone-400">『六壬大全』 卷2</span></p>`).join('')}</div>
      <div class="mt-3"><span class="text-[11px] font-bold text-stone-600 block mb-1">천지반 (위: 천반 · 아래: 지반 · 천장)</span>${plate}</div>
      ${note('구종문(九宗門: 적극·비용·섭해·요극·묘성·별책·팔전·복음·반음)을 적용합니다. 섭해과는 『六壬大全』 권7 규칙(본가까지 받는 극의 깊이 → 견기격 맹신 → 찰미격 중신 → 철하격 강일 간상·유일 지상)을 따르며, 원문 예제 4개(丁卯·庚子·庚戌·甲午일)와 삼전이 일치함을 확인했습니다. 『六壬大全』 課體 예제(「○○日○時○將占」) 26개와 대조해 삼전 26개가 모두 일치하고 천장은 24개가 일치합니다(나머지 둘은 원문 오자 1건, 寅시를 낮 귀인으로 쓴 1건). 팔전과는 「凡干支同位無克 取陽順陰逆三神爲用」에 따라 간지 동위일에 상하극이 없으면 요극보다 먼저 정합니다. 尉山人 계열은 천반 맹중으로 판정하므로 결과가 다를 수 있습니다. 천을귀인은 『六壬大全』의 晝·暮 귀인(甲戊庚 丑·未, 乙己 子·申, 丙丁 亥·酉, 辛 午·寅, 壬癸 巳·卯)을 쓰고, 귀인이 지반 亥~辰에 있으면 순행·巳~戌이면 역행합니다(권2 「順治謂在天門之前 地戶之後」). 낮·밤은 권11 「尤宜逐季推尋日出日入之時，極準」에 따라 그날 그 장소의 실제 일출·일몰로 가릅니다(卯·酉로만 자르는 법은 원문이 덜 정확하다고 한 방식).')}`;
    return beginner ? begin : expert;
  }

  // 득괘 방식 선택(시간·시초·동전) + 간략 연출: 초효부터 한 줄씩 올라오며 각 효의 셈을 짧게 보여 준다
  function castPanel(cc) {
    const mode = cc ? cc.method : 'time';
    const tab = (key, label, action) => `<button type="button" data-action="${action}" class="flex-1 px-2 py-1.5 rounded-lg text-xs font-bold border ${mode === key ? 'bg-emerald-700 text-white border-emerald-700' : 'bg-white text-emerald-800 border-emerald-300'}">${label}${mode === key && key !== 'time' ? ' ↻' : ''}</button>`;
    const tabs = `<div class="flex gap-1.5 pt-1">${tab('time', '🕰 시간', 'coin-clear')}${tab('yarrow', '🌾 시초', 'yarrow')}${tab('coin', '🪙 동전', 'coin')}</div>`;
    if (!cc || !cc.values) return tabs + '<p class="text-[11px] text-stone-500">시간 득괘: 선택한 기준 시각의 연·월·일·시 수로 괘를 짓습니다. 시초·동전을 누르면 직접 뽑습니다(다시 누르면 새로 뽑기).</p>';
    const animate = cc.at && Date.now() - cc.at < 1500;
    const NAME = { 6: '노음', 7: '소양', 8: '소음', 9: '노양' };
    const how = (i) => {
      const d = cc.detail && cc.detail[i];
      if (!d) return '';
      if (cc.method === 'yarrow') {
        let t = 49; const seq = [t];
        d.steps.forEach(st => { t -= st.removed; seq.push(t); });
        return `${seq.join('→')} ÷4`;
      }
      return d.coins.map(c => (c ? '앞' : '뒤')).join('') + ` = ${d.value}`;
    };
    const rows = cc.values.map((v, i) => ({ v, i })).reverse().map(({ v, i }) => {
      const yang = v === 7 || v === 9, mov = v === 6 || v === 9;
      const bar = yang ? '<span class="inline-block w-16 h-2 rounded bg-stone-800"></span>'
        : '<span class="inline-flex gap-2"><span class="inline-block w-7 h-2 rounded bg-stone-800"></span><span class="inline-block w-7 h-2 rounded bg-stone-800"></span></span>';
      return `<div class="flex items-center gap-2 text-[11px] ${animate ? 'cast-line' : ''}" style="${animate ? `animation-delay:${i * 140}ms` : ''}">
        <span class="w-8 text-stone-500">${i + 1}효</span>${bar}<span class="w-14 font-bold ${mov ? 'text-rose-600' : 'text-stone-700'}">${v} ${NAME[v]}${mov ? '●' : ''}</span><span class="text-stone-400 font-mono">${how(i)}</span></div>`;
    }).join('');
    return tabs + `<div class="rounded-lg border border-emerald-200 bg-white/70 p-2 space-y-1">${rows}</div>`;
  }

  function liuyaoHTML(res, beginner, state) {
    const Y = res.liuyao, J = res.liuyaoJudge;
    const cc = state.coinCast;
    const castName = cc ? (cc.method === 'yarrow' ? '시초 득괘(大衍筮法)' : '동전 득괘(擲錢法)') : '';
    const vals = cc && cc.values ? ` · 초효부터 ${cc.values.join('·')} (6 노음·7 소양·8 소음·9 노양)` : '';
    const src = cc ? castName + vals : `${momentLabel(res)} 매화 득괘`;
    const domainName = { wealth: '재물', career: '직업', love: '연애', exam: '시험·문서', move: '이동·이사', health: '건강' }[state.qaDomain] || '재물';
    const begin = card(`
      <h4 class="text-sm font-bold text-emerald-900">🪙 ${Y.hex.name}${Y.bianHex ? ' → ' + Y.bianHex.name : ''}</h4>
      <p>질문 분야 <strong>${domainName}</strong>의 용신은 <strong>${J.want}</strong>효입니다. ${J.text}</p>
      ${Y.hex.ci ? `<p class="text-[12px] font-serif-kr bg-white/70 rounded-lg border border-emerald-200 px-3 py-2">『周易』 ${Y.hex.hanja}: 「${Y.hex.ci}」${Y.hex.xiang ? `<br><span class="text-stone-500">象曰: ${Y.hex.xiang}</span>` : ''}${Y.movingSet.map(i => `<br>${Y.hex.yao[i]}`).join('')}${Y.bianHex ? `<br><span class="text-stone-500">변괘 ${Y.bianHex.hanja}: 「${Y.bianHex.ci}」</span>` : ''}</p>` : ''}
      ${castPanel(cc)}
      ${note(`${src} · 질문 분야는 아래 '분야 질문' 탭의 선택을 따릅니다.`)}${note('시초법: 「繫辭上傳」 제9장 大衍之數(50개 중 49개 사용, 分二·掛一·揲四·歸奇, 세 번 변해 한 효)를 朱熹 「筮儀」 절차대로 재현하며, 노음·소양·소음·노양 확률은 1/16·5/16·7/16·3/16입니다. 동전법은 동전 3개(앞 3·뒤 2)의 합으로 1/8·3/8·3/8·1/8입니다. 난수는 기기의 암호학적 난수(crypto)를 씁니다.')}`, 'bg-emerald-50/70 border-emerald-200');
    const rows = Y.yaos.slice().reverse().map(y => `<tr class="${y.se ? 'bg-amber-50' : y.eung ? 'bg-indigo-50/60' : ''}"><td class="py-1.5">${y.pos}효 ${y.yang ? '⚊' : '⚋'}${y.moving ? '<span class="text-rose-600">●</span>' : ''}</td><td>${y.god}</td><td class="font-serif-kr font-bold">${y.gz}${y.kong ? '<span class="text-[9px] text-stone-400">(공)</span>' : ''}</td><td>${y.rel}${y.fu ? `<span class="block text-[10px] text-violet-700">伏 ${y.fu.gz} ${y.fu.rel}</span>` : ''}</td><td>${y.se ? '<b class="text-amber-700">世</b>' : y.eung ? '<b class="text-indigo-700">應</b>' : ''}</td><td class="text-[10px]">${y.bian ? y.bian.gz + ' ' + y.bian.rel : ''}</td></tr>`).join('');
    const expert = `${castPanel(cc)}<div class="text-xs text-stone-600 mb-2 mt-2">${src} · ${Y.palaceName} ${Y.kind} · 세 ${Y.se}효 · 응 ${Y.eung}효 · 일진 공망 ${Y.kong.map(b => BH[b]).join('')}</div>
      <div class="overflow-x-auto"><table class="w-full text-center text-xs border-collapse"><thead class="bg-stone-100 text-stone-600"><tr><th class="py-2">효</th><th>육신</th><th>납갑</th><th>육친(복신)</th><th>세응</th><th>변효</th></tr></thead><tbody class="divide-y divide-stone-200">${rows}</tbody></table></div>
      <p class="text-xs mt-2">${J.text}</p>${note('경방(京房) 팔궁·납갑법으로 세응·육친을 배치합니다. 괘에 없는 육친은 『卜筮正宗』 「(本宮)首卦…爲本宮下七卦之伏神」에 따라 본궁 팔순괘 같은 자리의 효를 복신(伏)으로 표시하며, 이 책이 괘마다 든 복신 예시(한 육친만 빠진 괘 30괘·다 갖춘 괘 6괘)와 모두 일치합니다. 용신 판정 문장은 월건 왕상휴수·일진 생극·공망·동효를 반영한 앱의 요약이고, 괘사·효사는 『周易』 경문(維基文庫本)을 그대로 실었습니다.')}`;
    return beginner ? begin : expert;
  }

  function ninestarHTML(res, beginner) {
    const N = res.ninestar;
    const begin = card(`
      <h4 class="text-sm font-bold text-sky-900">⭐ 본명성 ${N.honmeiInfo.n}(${N.honmeiInfo.h})</h4>
      <p>${N.honmeiInfo.desc} 월명성 <strong>${N.getsuInfo.n}</strong>은 속마음과 어린 시절 성향을 나타냅니다.</p>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${chip(`${N.targetYear}년 길방`, N.bestDir, 'border-sky-200')}${chip(`${N.targetYear}년 피할 방향`, Object.keys(N.bad).map(p => `${N.DIR8[p]}(${N.bad[p].join('·')})`).join(', '), 'border-rose-200')}</div>`, 'bg-sky-50/70 border-sky-200');
    const order = [4, 9, 2, 3, 5, 7, 8, 1, 6];
    const grid = '<div class="grid grid-cols-3 gap-2 text-xs">' + order.map(p => {
      const st = N.board[p];
      const bad = N.bad[p];
      const good = N.goods.find(g => g.palace === p);
      return `<div class="p-2.5 rounded-xl border ${bad ? 'bg-rose-50 border-rose-200' : good ? 'bg-emerald-50 border-emerald-300' : 'bg-stone-50 border-stone-200'}"><div class="font-bold text-stone-700">${N.DIR8[p]}</div><div class="font-serif-kr">${N.NINE[st].h}</div><div class="text-[10px] ${bad ? 'text-rose-600' : 'text-emerald-700'}">${bad ? bad.join('·') : good ? good.t : ''}</div></div>`;
    }).join('') + '</div>';
    const expert = `<div class="text-xs text-stone-600 mb-2">${N.targetYear}년 연반 중궁 ${N.NINE[N.center].h} · 본명성 ${N.honmeiInfo.h} · 월명성 ${N.getsuInfo.h}</div>${grid}${note('입춘 기준 연도로 본명성을, 절입 월로 월명성을 계산합니다. 연반은 정보입력 탭 그래프의 기준일 연도입니다. 연반 비행(낙서 순서)과 각 별의 괘 상·덕은 『周易』 「說卦傳」·낙서(洛書)에 근거하지만, 본명성으로 성격과 길방을 보는 구성기학 자체는 20세기 일본에서 정리된 체계로 고전 원전이 없음을 밝혀 둡니다.')}`;
    return beginner ? begin : expert;
  }

  function astroHTML(res, beginner) {
    const A = res.astro;
    const H = A.honmyeong;
    const begin = card(`
      <h4 class="text-sm font-bold text-violet-900">🌙 본명숙: ${H.k}수(${H.h}宿)</h4>
      <p>${H.desc}</p>
      ${H.leap ? `<p class="text-[11px] text-amber-700">윤달생 — 『宿曜經』에는 윤달 규정이 없어 본달의 수 배당표로 셈했습니다.</p>` : ''}
      ${H.quote ? `<p class="text-[11px] text-stone-500">원문 『宿曜經』: <span class="font-serif-kr">「此宿生人, ${H.quote}」</span></p>` : ''}
      ${A.available ? `<p>태어난 순간 해는 <strong>${A.bodies[0].sign}</strong>, 달은 <strong>${A.bodies[1].sign}</strong>, 동쪽 지평선(명궁)은 <strong>${A.asc.sign}</strong>에 있었습니다.</p>` : ''}`, 'bg-violet-50/70 border-violet-200');
    const rows = A.available ? A.bodies.concat(A.yu).map(b => `<tr><td class="py-1.5 text-left">${b.name}</td><td>${b.lon.toFixed(1)}°</td><td>${b.sign} ${b.deg.toFixed(0)}°</td><td class="font-serif-kr">${b.su}</td></tr>`).join('') : '';
    const expert = A.available
      ? `<div class="text-xs text-stone-600 mb-2">명궁(상승점) ${A.asc.sign} ${A.asc.deg.toFixed(1)}° · ${A.asc.su}</div><div class="overflow-x-auto"><table class="w-full text-center text-xs"><thead class="bg-stone-100 text-stone-600"><tr><th class="py-2 text-left">천체</th><th>황경</th><th>황도궁</th><th>28수 입숙도</th></tr></thead><tbody class="divide-y divide-stone-200">${rows}</tbody></table></div>
        ${note('천체 위치는 천문 계산 라이브러리(astronomy-engine)로 구한 실제 지심 황경입니다. 28수는 각 수의 거성(距星) 28개의 실제 좌표(Hipparcos·Gaia, 세차·고유운동 반영)로 그날 적경을 비교해 정하며, 입숙도는 그 수 거성에서 떨어진 적경 각도입니다(거성은 1752년 개정 이후 현행 기준). 나후·계도는 명리가(星命家) 관례대로 나후=달 강교점, 계도=달 승교점으로 둡니다(청 시헌력 신법은 반대로 정의했으나 명리가는 따르지 않음 — 鈕衛星 2010, 黃一農 1993). 월패는 달의 평균 원지점입니다. 자기(紫氣)는 28년에 하늘을 한 바퀴 도는 가상의 별로 대응하는 천문 현상이 없고, 『張果星宗』 「紫氣算法」(積日에서 1,288을 빼고 10,228일 주기로 나눔)은 확보했으나 積日의 기준일이 책에 없어 위치를 정할 수 없으므로 싣지 않았습니다(사여는 여러 경로로 전래되어 판본마다 이름과 뜻이 바뀌었다는 연구: 이은희·한영호·강민정 2014, 『한국과학사학회지』 36-3). 본명숙은 숙요경의 음력 월·일 표로 구합니다.')}`
      : note('천체 계산 모듈을 불러오지 못했습니다.');
    return beginner ? begin : expert;
  }

  function tojeongHTML(res, beginner) {
    const T = res.tojeong;
    const dang = `<div class="grid grid-cols-2 sm:grid-cols-4 gap-2">${T.dang.map(d => chip(d.lab, `${d.star}(${d.h})<span class="block text-[10px] font-normal text-stone-500">${d.desc}</span>`, 'border-amber-200')).join('')}</div>`;
    const verse = T.available && T.verse ? `<div class="rounded-lg border border-amber-200 bg-white/70 p-3 space-y-1">
        <p class="text-base font-bold text-amber-900 tracking-wide">${T.verse[0]}</p>
        <p class="text-xs text-stone-500">${T.verse[1]}</p>
        ${T.meaning ? `<p class="text-sm text-stone-700">${T.meaning}</p>` : ''}</div>` : '';
    const src = note('작괘법: 한국민족문화대백과사전 「토정비결」 — (나이+당년 태세수)÷8, (생월 일수+생월 월건수)÷6, (생일+생일 일진수)÷3, 나머지 0은 8·6·3. 年數·月數·日數는 60갑자 조견표, 괘사 원문은 낭월학당 박주현 게시 144괘 원문을 따랐습니다. 풀이 문장은 원문을 현대어로 옮긴 것이며, 월별 풀이는 판본 차이가 커서 싣지 않았습니다. 토정비결은 조선 후기 민간에서 형성되어 사본마다 점법이 변해 왔다는 연구가 있습니다(임채우 2015, 『동서철학연구』 77).');
    const leapP = T.leapNote ? `<p class="text-[11px] text-amber-700">${T.leapNote}</p>` : '';
    const begin = card(`
      <h4 class="text-sm font-bold text-amber-900">📜 ${T.available ? `${T.targetYear}년 토정비결 ${T.code}괘` : '토정비결 작괘 불가'}</h4>
      ${verse}${leapP}
      <p class="text-xs text-stone-600">아래는 당사주 12성으로 본 시기별 흐름입니다.</p>${dang}${src}`, 'bg-amber-50/70 border-amber-200');
    const expert = card(`${T.available ? `<p class="font-mono text-[11px]">${T.detail}</p>` : ''}${leapP}${verse}${dang}${src}${note('당사주: 子에 천귀성을 붙여 12성을 차례로 놓고, 생년지 → 생월 수 → 생일 수 → 생시 순으로 세어 초년·중년·말년·평생의 별을 정합니다. 천귀·천복·천권·천간·천문·천예·천수는 길성, 천액·천파·천역·천고·천인은 흉성입니다(한국민족문화대백과사전 「당사주」, 참고 『唐四柱要覽』). 『당사주』의 계통은 송~명대 『연금두수삼세상』에서 비롯된 것으로 추정됩니다(김시덕 2011, 『서지학보』 37).')}`);
    return beginner ? begin : expert;
  }

  function taiyiHTML(res, beginner) {
    const T = res.taiyi;
    const begin = card(`
      <h4 class="text-sm font-bold text-stone-800">🌌 ${T.year}년(${T.sui}) 태을 세계(歲計)</h4>${T.start ? `<p class="text-[11px] text-stone-500">이 해는 ${T.start}(음력 11월 초하루)부터 셉니다 — 그래프 기준일 기준</p>` : ''}
      <p>태을신수는 개인보다 <strong>나라·시대 단위의 운</strong>을 보는 체계입니다. ${T.year}년 태을은 <strong>${T.palaceName}</strong>에 들어간 지 <strong>${T.inYear}년째</strong>로, 이해의 소임은 <strong>${T.duty}</strong>입니다. 천목(文昌)은 <strong>${T.tianmu}</strong>, 계신은 <strong>${T.jishen}</strong>에 있습니다.</p>
      ${T.month ? `<p>이달(${T.month.monthGz}월) 월계: 태을 <strong>${T.month.palaceName}</strong> 입궁 ${T.month.inN}개월째 · 천목 ${T.month.tianmu} · 계신 ${T.month.jishen}</p>` : ''}
      <p>주인(主·지키는 쪽)의 수 <strong>주산 ${T.zhuSuan}</strong>, 손님(客·먼저 움직이는 쪽)의 수 <strong>객산 ${T.keSuan}</strong>입니다. ${T.flags.length ? `이해의 국면: ${T.flags.map(f => `<strong>${f[0]}</strong>(${f[1].split(' — ')[0]})`).join(', ')}.` : '掩·囚·關·格·對에 해당하는 국면은 없습니다.'}</p>
      <p class="text-[11px] text-stone-500">「主客者先後之理 動靜之義… 陳兵原野先動者爲客 後應者爲主」 — 원문은 주·객의 수를 크기로 비교해 우열을 정하지 않으므로 앱도 우열 판정을 하지 않습니다.</p>
      <p class="text-[11px] text-stone-500 font-serif-kr">「常考之順行八宮 不游中五 三年徙一宮 第一年治天… 第二年治地… 第三年治民」 — 『太乙金鏡式經』</p>`, 'bg-stone-50 border-stone-200');
    const expert = card(`<span class="font-bold text-stone-800 block">【세계】 ${T.year}년 歲計(${T.start || '-'} 시작) · 제${T.ji}기(紀) · 太乙 ${T.palaceName} 입궁 ${T.inYear}년 · 天目 ${T.tianmu}(${T.tianmuPos}) · 計神 ${T.jishen} · 太歲 ${T.sui}</span>
      <p class="font-mono text-[11px]">${T.detail}</p>
      <p class="mt-1">文昌(主目) ${T.tianmu}(${T.tianmuPos}) → <strong>主算 ${T.zhuSuan}</strong> · 主大將 ${T.zhuGen.big === 5 ? '중5' : T.zhuGen.big}궁 · 主參將 ${T.zhuGen.small === 5 ? '중5' : T.zhuGen.small}궁<br>始擊(客目) ${T.shiji}(${T.shijiPos}) → <strong>客算 ${T.keSuan}</strong> · 客大將 ${T.keGen.big === 5 ? '중5' : T.keGen.big}궁 · 客參將 ${T.keGen.small === 5 ? '중5' : T.keGen.small}궁 <span class="text-stone-400">(陽局 제${T.ju}국)</span></p>
      ${T.flags.length ? `<ul class="list-disc pl-4 text-[12px]">${T.flags.map(f => `<li><strong>${f[0]}</strong> ${f[1]}</li>`).join('')}</ul>` : '<p class="text-[12px] text-stone-500">掩·囚·關·格·對 해당 없음</p>'}${T.month ? `<span class="font-bold text-stone-800 block mt-2">【월계】 ${T.month.sui}년 歲 ${T.month.monthGz}월 · 제${T.month.ji}기 · 太乙 ${T.month.palaceName} 입궁 ${T.month.inN}개월 · 天目 ${T.month.tianmu}(${T.month.tianmuPos}) · 計神 ${T.month.jishen} · 主算 ${T.month.zhuSuan} · 客算 ${T.month.keSuan}${T.month.flags.length ? ' · ' + T.month.flags.map(f => f[0]).join('') : ''}</span><p class="font-mono text-[11px]">積月 ≡ ${T.month.n} (mod 360) — 甲子·甲午 所求年 天正十一月(甲子월) = 1</p>` : ''}`) +
      note('『太乙金鏡式經』(唐 王希明 撰, 『四庫全書』 수록) 卷1의 산식 그대로입니다: 개원 12년(724) 甲子 = 적년 1,937,281, 周紀法 360·元法 72·太乙小周法 24·天目周法 18. 원문 「六紀」 표(紀首의 태을궁·천목·계신)와 여섯 기 모두 일치함을 확인했습니다. 해의 경계는 원문 「所求年天正十一月經朔」·六紀 「十一月建甲子」에 따라 음력 11월 초하루입니다(원문은 평균 삭인 經朔, 앱은 실제 삭이라 하루 안팎 차이가 날 수 있음). 월계는 같은 권 「推六紀月建法」(甲子·甲午 所求年 十一月建甲子 = 一紀 첫 달, 三十年 三百六十個月, 윤달은 절기 달로 셈)대로 세며, 원문 六紀 표 여섯 기와 모두 일치합니다. 태을 九宮은 낙서와 달리 「乾巽爲一九」로 한 자리 비켜 있어 1乾·2離·3艮·4震·6兌·7坤·8坎·9巽입니다. 始擊은 卷2 「以計神加和德宮 求文昌所臨宮」, 주산·객산은 「若天目在正宮則按本數 若天目間神則加一數而行筭 至太乙宮止」(목이 태을궁에 있으면 그 궁의 수), 대장은 「得十置一 得二十四棄二十置四」, 참장은 대장×3의 끝자리입니다. 卷2 陽局 立成表 72국과 대조해 태을궁·천목·계신·시격은 판독되는 71국 모두, 주산·객산은 69국이 일치했고, 나머지 2국(39국 주산 二十五 → 계산 35, 50국 주산 六 → 계산 16)은 같은 규칙의 다른 국과 어긋나는 원문 판본의 글자 탈오로 보입니다. 掩·囚·關·格·對는 卷3 정의대로 표시하고, 앞뒤 방향 정의가 필요한 擊·迫과 사신(四神)·대유·소유 한(限)·일계·시계는 아직 계산하지 않습니다.');
    return beginner ? begin : expert;
  }

  function unsupportedHTML(key) {
    const name = '하락이수';
    return card(`<h4 class="text-sm font-bold text-stone-700">🛠 ${name}는 아직 계산하지 않습니다</h4>
      <p>${name}는 유파마다 산식과 기준 수가 크게 다르고, 앱에서 검증할 수 있는 기준 자료를 확보하지 못했습니다. 이전 버전은 날짜 숫자를 단순히 더한 임의의 값을 보여 주었기 때문에, 근거 없는 결과를 보여 주지 않도록 계산을 중단했습니다.</p><p class="text-[11px] text-stone-500 mt-1">학위논문으로 전민관(2020, 원광대 박사) 「『河洛理數』의 命運理論 硏究」, 김병조(2007, 공주대 석사) 「河洛理數 數論에 관한 고찰」, 학술지 논문으로 노희범(2025, 『동양문화융합』 1-1)의 대정수·하락이수 비교가 있습니다. 전민관은 산식이 복잡하고 풀이의 신뢰성이 문제라고 지적했습니다. 앱에서 대조할 원문 산식 전문은 아직 확보하지 못했습니다.</p>`);
  }

  function summaryOf(key, res, natal, state) {
    const an = res.an;
    const SK = '갑을병정무기경신임계';
    switch (key) {
      case 'bazi': return { badge: `일간 ${SH[natal.day.stem]} · ${an.label} · 용신 ${S.ELH[an.yongEl]}`, beg: `${an.label} 사주로 ${S.EL[an.yongEl]}(${an.yongRole}) 기운이 도움이 됩니다.`, exp: `${an.label} (${an.deukRyeong ? '득령' : '실령'}·${an.deukJi ? '득지' : '실지'}·${an.deukSe ? '득세' : '실세'}) · 용신 ${S.EL[an.yongEl]}(${an.yongRole}) · 희신 ${S.EL[an.heeEl]} · 기신 ${S.EL[an.giEl]}` };
      case 'ziwei': return res.ziwei ? { badge: `명궁 ${BH[res.ziwei.ming]} · ${res.ziwei.mingMain.join('·')}`, beg: `명궁 주성은 ${res.ziwei.mingMain.join('·')}입니다. ${res.ziwei.mingMain.map(n => res.ziwei.ZW_STAR_INFO[n][1]).join(' ')}`, exp: `${res.ziwei.gukName} · 신궁 ${res.ziwei.shenPalace} · 화록 ${res.ziwei.huaPalace['화록'] ? res.ziwei.huaPalace['화록'].palace : '-'} · 화기 ${res.ziwei.huaPalace['화기'] ? res.ziwei.huaPalace['화기'].palace : '-'}` } : { badge: '시간 모름', beg: '자미두수는 출생 시간이 필요합니다.', exp: '시간 미상으로 명반 미작성' };
      case 'qimen': { const Q = res.qimen; const my = Q.palaces[Q.myPalace]; return { badge: `${Q.yang ? '양둔' : '음둔'} ${Q.juNum}국 · 일간 ${my ? my.name : ''}`, beg: `일간 궁의 문은 ${my && my.door ? Q.QM_DOOR[my.door] : '-'}, 길한 방향은 ${Q.goodDirs.map(g => g.dir).join('·') || '없음'}입니다.`, exp: `${Q.term} ${Q.yuan} ${Q.juNum}국 · 직부 ${Q.zhifu} · 직사 ${Q.zhishi}` }; }
      case 'liuren': { const L = res.liuren; return { badge: `삼전 ${L.chuan.map(c => c.gz).join('→')}`, beg: `시작은 ${L.chuan[0].gen}, 결과는 ${L.chuan[2].gen}(${L.GEN_MEAN[L.chuan[2].gen]})의 흐름입니다.`, exp: `${L.method} · 월장 ${L.jiangName} · 삼전 ${L.chuan.map(c => c.gz + c.gen).join('→')}` }; }
      case 'liuyao': return { badge: `${res.liuyao.hex.name} · ${res.liuyao.palaceName}`, beg: res.liuyaoJudge.text, exp: `세 ${res.liuyao.se}효 응 ${res.liuyao.eung}효 · ${res.liuyaoJudge.text}` };
      case 'ichin': return { badge: `${res.ichin.ben.name} → ${res.ichin.bian.name}`, beg: `${res.ichin.ben.meaning} (${res.ichin.tiyong.k})`, exp: `${res.ichin.method}` };
      case 'ninestar': return { badge: `${res.ninestar.honmeiInfo.n} · 길방 ${res.ninestar.bestDir}`, beg: `${res.ninestar.targetYear}년 길한 방향은 ${res.ninestar.bestDir}입니다.`, exp: `본명 ${res.ninestar.honmeiInfo.h} · 월명 ${res.ninestar.getsuInfo.h} · 연반 중궁 ${res.ninestar.NINE[res.ninestar.center].h}` };
      case 'astro': return { badge: `본명숙 ${res.astro.honmyeong.h}${res.astro.available ? ' · 명궁 ' + res.astro.asc.sign.split('(')[0] : ''}`, beg: res.astro.honmyeong.desc, exp: res.astro.available ? `태양 ${res.astro.bodies[0].sign} · 달 ${res.astro.bodies[1].sign} · 상승 ${res.astro.asc.sign}` : '' };
      case 'tojeong': return { badge: res.tojeong.available ? `${res.tojeong.targetYear}년 ${res.tojeong.code}괘` : '당사주', beg: res.tojeong.available && res.tojeong.verse ? `${res.tojeong.verse[0]} — ${res.tojeong.meaning || ''}` : res.tojeong.dang.map(d => `${d.lab} ${d.star}`).join(' · '), exp: res.tojeong.available ? res.tojeong.detail : '' };
      case 'taiyi': { const T = res.taiyi; return { badge: `${T.year} 태을 ${T.palace}궁`, beg: `${T.year}년 태을은 ${T.palaceName} 입궁 ${T.inYear}년째(${T.duty.split(' — ')[0]}) — 나라·시대 단위의 운입니다.`, exp: `제${T.ji}기 · 天目 ${T.tianmu} · 計神 ${T.jishen} · 主算 ${T.zhuSuan} · 客算 ${T.keSuan} · 太歲 ${T.sui}` }; }
      default: return { badge: '계산하지 않음', beg: '검증된 산식이 없어 결과를 표시하지 않습니다.', exp: '검증된 산식이 없어 결과를 표시하지 않습니다.' };
    }
    void SK; void state;
  }

  function allHTML(res, natal, state) {
    const keys = ['bazi', 'ziwei', 'astro', 'qimen', 'liuren', 'liuyao', 'ichin', 'ninestar', 'tojeong', 'taiyi', 'halak'];
    const names = { bazi: '사주명리', ziwei: '자미두수', astro: '칠정·숙요', qimen: '기문둔갑', liuren: '대육임', liuyao: '육효', ichin: '주역·매화', ninestar: '구성기학', tojeong: '토정·당사주', taiyi: '태을신수', halak: '하락이수' };
    const basis = { bazi: '출생', ziwei: '출생', astro: momentLabel(res), qimen: momentLabel(res), liuren: momentLabel(res), liuyao: state.coinCast ? (state.coinCast.method === 'yarrow' ? '시초' : '동전') : momentLabel(res), ichin: momentLabel(res), ninestar: '출생+기준연도', tojeong: '기준연도', taiyi: '기준연도', halak: '-' };
    return `<div class="overflow-x-auto"><table class="w-full text-xs"><thead class="bg-stone-100 text-stone-600"><tr><th class="py-2 px-2 text-left">체계</th><th class="text-left">핵심 결과</th><th>기준</th></tr></thead><tbody class="divide-y divide-stone-200">${keys.map(k => { const s = summaryOf(k, res, natal, state); return `<tr><td class="py-2 px-2 font-bold whitespace-nowrap">${names[k]}</td><td class="py-2"><div class="font-semibold text-stone-800">${esc(s.badge)}</div><div class="text-[11px] text-stone-500">${s.beg}</div></td><td class="text-center text-[10px] text-stone-500 whitespace-nowrap">${basis[k]}</td></tr>`; }).join('')}</tbody></table></div>
      ${note('체계마다 보는 대상(평생·특정 순간·한 해)이 달라 결과가 서로 일치하지 않는 것이 정상입니다. 점술 체계(기문·육임·육효·매화)는 상단에서 출생 시각/지금 중 기준을 고를 수 있습니다.')}`;
  }

  function renderDynamic(res, natal, state) {
    const sys = state.system;
    if (sys === 'bazi' || sys === 'ziwei' || sys === 'ichin') return;
    const m = META[sys] || META.all;
    document.getElementById('dynCategoryTag').innerText = m[0];
    document.getElementById('dynTitle').innerText = m[1];
    document.getElementById('dynSubtitle').innerText = m[2];
    const s = summaryOf(sys, res, natal, state);
    document.getElementById('dynMetaBadge').innerText = s.badge;
    const beg = document.getElementById('dynBeginnerSection');
    const exp = document.getElementById('dynExpertSection');
    let b, e;
    switch (sys) {
      case 'qimen': b = qimenHTML(res, true); e = qimenHTML(res, false); break;
      case 'liuren': b = liurenHTML(res, true); e = liurenHTML(res, false); break;
      case 'liuyao': b = liuyaoHTML(res, true, state); e = liuyaoHTML(res, false, state); break;
      case 'ninestar': b = ninestarHTML(res, true); e = ninestarHTML(res, false); break;
      case 'astro': b = astroHTML(res, true); e = astroHTML(res, false); break;
      case 'tojeong': b = tojeongHTML(res, true); e = tojeongHTML(res, false); break;
      case 'taiyi': b = taiyiHTML(res, true); e = taiyiHTML(res, false); break;
      case 'halak': b = unsupportedHTML(sys); e = b; break;
      default: b = allHTML(res, natal, state); e = b;
    }
    beg.innerHTML = b;
    exp.innerHTML = e;
  }

  root.RenderSystems = { renderZiwei, renderIchin, renderDynamic, summaryOf, lineHTML };
})(typeof globalThis !== 'undefined' ? globalThis : this);

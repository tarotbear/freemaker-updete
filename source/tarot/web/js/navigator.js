// 타곰이 해석 네비게이터
// 카드 뜻은 사용자 키워드(cards-data.js)만 쓴다. 새 뜻을 지어내지 않고,
// 자리의 역할 · 정/역방향 · 카드끼리의 관계(흐름, 비교, 수트 분포)로 읽는 길을 안내한다.

import { analyze, seeded, BLOCK_ROLES } from "./ai/engine.js";
import { judgmentHTML, narrativeHTML, flipLine, splitLine, linkLine, suitFitLine } from "./ai/talk.js";

// ---------------------------------------------------------------- 한국어 조사
function hasJong(word) {
  const s = String(word).replace(/[^가-힣0-9A-Za-z]/g, "");
  const ch = s[s.length - 1];
  if (!ch) return false;
  const c = ch.charCodeAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 !== 0;
  if (/[0-9]/.test(ch)) return "013678".includes(ch);
  return false;
}
/** josa("바보", "이", "가") → "바보가" */
export function josa(word, withJong, noJong) {
  return word + (hasJong(word) ? withJong : noJong);
}
const q = (w) => `‘${w}’`;
// 받침에 맞춘 조사: P(w, "을", "를"). 으로/로는 ㄹ받침이면 로.
function P(w, a, b) {
  if (a === "으로") {
    const s = String(w).replace(/[^가-힣0-9A-Za-z]/g, "");
    const c = s.charCodeAt(s.length - 1);
    const rieul = c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 === 8;
    return w + (hasJong(w) && !rieul ? "으로" : "로");
  }
  return w + (hasJong(w) ? a : b);
}
const ye = (w) => P(w, "이에요", "예요");
// 따옴표 키워드 + 조사 (HTML 이스케이프 포함)
const Q = (w, a, b2) => esc(q(w)) + (a ? P(w, a, b2).slice(String(w).length) : "");
const B = (w, a, b2) => b(w) + (a ? P(w, a, b2).slice(String(w).length) : "");

// 괄호 설명을 뗀 짧은 키워드 (문장에 엮을 때만 쓴다. 칩에는 원문 그대로)
const short = (w) => w.replace(/\(.*?\)/g, "").trim() || w;

// ---------------------------------------------------------------- 자리 역할
// desc: 이 자리가 보여 주는 것 (명사구). say(a, b): 키워드 둘을 엮는 한 문장.
const ROLE = {
  core: { desc: "지금 가장 필요한 핵심 메시지", say: (a, b) => `이번 리딩의 중심은 ${q(a)}, ${q(b)} 같은 모습이에요. 다른 생각은 잠시 내려놓고 이 말부터 붙잡아 보세요.` },
  past: { desc: "지금 상황을 만든 지난 흐름", say: (a, b) => `${q(a)}, ${q(b)} 같은 일이 지금 상황의 바탕이 됐다고 볼 수 있어요.` },
  recentPast: { desc: "막 지나가고 있는 일", say: (a, b) => `${q(a)}, ${q(b)} 같은 기운은 이제 지나가는 중이에요. 붙잡을지 흘려보낼지 정할 때예요.` },
  present: { desc: "지금의 상태와 핵심", say: (a, b) => `지금 가장 크게 작용하는 건 ${q(a)}, ${q(b)} 같은 모습이에요.` },
  future: { desc: "이대로 갈 때 다가올 흐름", say: (a, b) => `이대로 흘러가면 ${q(a)}, ${q(b)} 같은 모습이 드러날 가능성이 커요.` },
  nearFuture: { desc: "곧 다가올 일", say: (a, b) => `머지않아 ${q(a)}, ${q(b)} 같은 일이 찾아올 수 있어요.` },
  outcome: { desc: "지금 흐름대로 갈 때 닿는 결과", say: (a, b) => `지금 방향 그대로라면 ${q(a)}, ${q(b)} 같은 결과에 닿기 쉬워요. 정해진 운명이라기보다 “현재 방향의 끝”이니 바꿀 여지도 있어요.` },
  advice: { desc: "풀어 가기 위해 할 일", say: (a, b) => `${q(a)}, ${q(b)} 같은 태도를 행동으로 옮긴다면 어떤 모습일지 떠올려 보세요. 그게 길잡이예요.` },
  obstacle: { desc: "막고 있는 것, 걸림돌", say: (a, b) => `${q(a)}, ${q(b)} 같은 면이 발목을 잡을 수 있어요. 어디서 그런 일이 생기는지 짚어 보세요.` },
  hidden: { desc: "보이지 않게 작용하는 것", say: (a, b) => `겉으로는 잘 안 보이지만 ${q(a)}, ${q(b)} 같은 기운이 밑에서 움직이고 있어요.` },
  env: { desc: "주변 사람과 바깥 상황의 영향", say: (a, b) => `주변에서는 ${q(a)}, ${q(b)} 같은 분위기가 나에게 영향을 주고 있어요.` },
  self: { desc: "질문자 자신의 마음과 모습", say: (a, b) => `지금 내 마음은 ${q(a)}, ${q(b)} 같은 상태예요. 스스로 고개가 끄덕여지는지 확인해 보세요.` },
  other: { desc: "상대의 마음과 모습", say: (a, b) => `상대는 지금 ${q(a)}, ${q(b)} 같은 마음에 가까워요.` },
  viewOther: { desc: "내 눈에 비친 상대", say: (a, b) => `나는 상대를 ${q(a)}, ${q(b)} 같은 사람으로 보고 있어요. 실제 상대의 마음(2번)과 겹치는지 비교해 보세요.` },
  viewMe: { desc: "상대 눈에 비친 나", say: (a, b) => `상대에게 나는 ${q(a)}, ${q(b)} 같은 모습으로 비치고 있어요. 내 실제 마음(1번)과 비교해 보세요.` },
  between: { desc: "두 사람 사이에 흐르는 분위기", say: (a, b) => `두 사람 사이에는 ${q(a)}, ${q(b)} 같은 공기가 흐르고 있어요.` },
  helper: { desc: "관계를 돕는 숨은 힘", say: (a, b) => `${q(a)}, ${q(b)} 같은 점이 관계를 받쳐 주는 숨은 힘이에요. 잘 살려 보세요.` },
  strength: { desc: "힘이 되어 줄 장점", say: (a, b) => `${q(a)}, ${q(b)} 같은 면이 나를 받쳐 주는 강점이에요.` },
  bright: { desc: "앞으로 기대할 수 있는 긍정적 변화", say: (a, b) => `잘 풀리면 ${q(a)}, ${q(b)} 같은 변화를 기대할 수 있어요.` },
  surface: { desc: "겉으로 드러난 문제", say: (a, b) => `겉으로 보이는 문제는 ${q(a)}, ${q(b)} 같은 모습이에요. 다만 이건 표면일 뿐이에요.` },
  essence: { desc: "외면해 온 진짜 문제", say: (a, b) => `진짜 문제는 ${q(a)}, ${q(b)} 쪽에 있어요. 알면서도 피하고 있던 건 아닌지 돌아보세요.` },
  trap: { desc: "스스로 빠져 있는 함정", say: (a, b) => `${q(a)}, ${q(b)} 같은 내 습관이 나를 같은 자리에 묶어 두고 있어요.` },
  coldView: { desc: "주변이 나를 보는 냉정한 시선", say: (a, b) => `주변에서는 나를 ${q(a)}, ${q(b)} 같은 모습으로 보고 있어요. 서운해도 한 번은 들어 볼 만한 시선이에요.` },
  frame: { desc: "깨부숴야 할 틀", say: (a, b) => `${q(a)}, ${q(b)} 같은 틀을 깨야 다음으로 넘어갈 수 있어요.` },
  breakthrough: { desc: "현실적인 돌파구", say: (a, b) => `현실적인 돌파구는 ${q(a)}, ${q(b)} 쪽이에요. 오늘 당장 해 볼 수 있는 작은 행동으로 바꿔 보세요.` },
  flowA: { desc: "A를 골랐을 때 거치는 과정", say: (a, b) => `A를 고르면 ${q(a)}, ${q(b)} 같은 과정을 지나게 돼요.` },
  resultA: { desc: "A를 골랐을 때의 결과", say: (a, b) => `A의 끝에는 ${q(a)}, ${q(b)} 같은 결과가 기다려요.` },
  flowB: { desc: "B를 골랐을 때 거치는 과정", say: (a, b) => `B를 고르면 ${q(a)}, ${q(b)} 같은 과정을 지나게 돼요.` },
  resultB: { desc: "B를 골랐을 때의 결과", say: (a, b) => `B의 끝에는 ${q(a)}, ${q(b)} 같은 결과가 기다려요.` },
  month: { desc: "그달의 분위기", say: (a, b) => `이달은 ${q(a)}, ${q(b)} 같은 분위기가 중심이에요.` },
  yearCore: { desc: "한 해를 꿰뚫는 핵심", say: (a, b) => `올 한 해를 꿰뚫는 말은 ${q(a)}, ${ye(q(b))}. 열두 달 카드를 이 말에 비춰 읽어 보세요.` },
  early: { desc: "월초의 흐름", say: (a, b) => `달의 시작은 ${q(a)}, ${q(b)} 같은 분위기로 열려요.` },
  mid: { desc: "중순의 에너지", say: (a, b) => `중순에는 ${q(a)}, ${q(b)} 같은 에너지가 커져요.` },
  late: { desc: "하순의 포인트", say: (a, b) => `하순에는 ${q(a)}, ${q(b)} 같은 일이 포인트가 돼요.` },
  warn: { desc: "주의할 변수", say: (a, b) => `${q(a)}, ${q(b)} 같은 일이 변수로 끼어들 수 있으니 미리 마음의 준비를 해 두세요.` },
  answer: { desc: "질문에 대한 답", say: (a, b) => `답의 분위기는 ${q(a)}, ${q(b)} 같은 모습이에요.` },
  motive: { desc: "이 질문을 하게 된 속마음", say: (a, b) => `이 질문 밑에는 ${q(a)}, ${q(b)} 같은 마음이 깔려 있어요.` },
  cross: { desc: "현재를 가로막거나 엇갈리는 힘", say: (a, b) => `${q(a)}, ${q(b)} 같은 힘이 지금 상황과 엇갈리고 있어요. 이게 풀려야 할 매듭이에요.` },
  root: { desc: "상황의 바탕, 무의식적인 뿌리", say: (a, b) => `이 일의 뿌리에는 ${q(a)}, ${q(b)} 같은 마음이 있어요. 스스로도 잘 의식하지 못했을 수 있어요.` },
  goal: { desc: "바라고 의식하는 것, 가능한 최선", say: (a, b) => `내가 바라는 것, 혹은 닿을 수 있는 최선은 ${q(a)}, ${q(b)} 같은 모습이에요.` },
  attitude: { desc: "이 상황에서 나의 자세", say: (a, b) => `나는 지금 이 일을 ${q(a)}, ${q(b)} 같은 자세로 대하고 있어요.` },
  hope: { desc: "바라면서도 두려워하는 것", say: (a, b) => `${q(a)}, ${q(b)} — 바라는 마음과 두려운 마음이 같이 섞여 있는 자리예요. 어느 쪽에 더 가까운지 솔직하게 물어보세요.` },
};

export const SPREAD_ROLES = {
  simple: ["core"],
  basic: ["past", "present", "future"],
  kind: ["self", "env", "strength", "advice", "bright"],
  bonecrusher: ["surface", "essence", "trap", "coldView", "frame", "breakthrough", "outcome"],
  seesaw: ["present", "flowA", "resultA", "flowB", "resultB"],
  yearly: [...Array(12).fill("month"), "yearCore"],
  monthly: ["early", "mid", "late", "warn", "advice"],
  relationship: ["self", "other", "viewOther", "viewMe", "between", "obstacle", "helper", "nearFuture", "outcome"],
  one: ["core"],
  "three-time": ["past", "present", "future"],
  "three-advice": ["present", "obstacle", "advice"],
  yesno: ["answer", "motive", "future"],
  celtic: ["present", "cross", "root", "recentPast", "goal", "nearFuture", "attitude", "env", "hope", "outcome"],
  horseshoe: ["past", "present", "hidden", "obstacle", "env", "advice", "outcome"],
  love7: ["self", "other", "between", "strength", "obstacle", "advice", "future"],
};

const SUIT = {
  w: { name: "완즈", theme: "열정과 행동" },
  c: { name: "컵", theme: "감정과 관계" },
  s: { name: "소드", theme: "생각과 갈등" },
  p: { name: "펜타클", theme: "현실과 돈" },
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const b = (s) => `<b>${esc(s)}</b>`;

// ---------------------------------------------------------------- 안내 만들기
/**
 * @param sp      스프레드 (spreads.js)
 * @param items   [{id, rev, flipped}]
 * @param CARD    id → 카드
 * @param opts    { reversedOn, question, topic? }
 * @returns [{ title, html, mood, focus? }] + steps.analysis (대화용 분석 결과)
 */
export function buildGuide(sp, items, CARD, opts = {}) {
  const revOn = opts.reversedOn !== false;
  const an = analyze(sp, items, CARD, { ...opts, roles: SPREAD_ROLES[sp.key] || [] });
  const rnd = seeded(an.seed);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const all = an.cards.map((c) => c && {
    ...c, roleKey: c.role, role: ROLE[c.role] || null, dir: c.rev ? "역방향" : "정방향",
    top: [...new Set([c.a, c.b, ...c.list.map((w) => w)])].slice(0, 4),
  });
  const open = all.filter(Boolean);
  const steps = [];
  steps.analysis = an;
  const question = an.q.raw;

  // 1. 인사
  const hidden = items.length - open.length;
  let hello = question
    ? `${q(question)}에 대한 ${b(sp.name)} 리딩이군요. 카드를 한 장씩 같이 읽어 볼게요.`
    : `${b(sp.name)} 리딩이군요. 질문을 적어 두면 타곰이가 질문에 맞는 키워드를 골라 읽을 수 있어요. 지금은 마음속 질문을 떠올리며 같이 읽어 봐요.`;
  if (hidden) hello += `<br><span class="nav-dim">아직 안 뒤집은 카드가 ${hidden}장 있어요. 뒤집은 카드부터 읽고, 전체 흐름은 다 뒤집은 뒤에 더 정확해져요.</span>`;
  hello += `<br><span class="nav-dim">카드 뜻은 연구소 키워드만 써요. 타곰이는 자리·방향·흐름으로 추론하고, 판단마다 근거 카드를 보여 줘요.</span>`;
  steps.push({ title: "타곰이의 인사", html: hello, mood: "wave" });

  // 1-2. 질문 읽기
  if (question) {
    const l = [];
    if (an.q.topic) l.push(`질문을 보니 ${b(an.q.topicName)}에 관한 고민이네요. 카드마다 키워드가 많으니, ${esc(an.q.area)} 쪽 말을 먼저 골라 읽을게요.`);
    else l.push(`질문에서 뚜렷한 분야는 안 보여요. 그래서 각 카드에서 앞쪽에 정리된 키워드부터 읽을게요.`);
    const typeLine = {
      yesno: "“될까, 안 될까”를 묻는 질문이라 마지막에 카드들의 기운을 모아 예·아니오 쪽으로 저울질해 볼게요.",
      when: "“언제”를 묻는 질문이라 키워드에 담긴 속도(빠름·느림)와 흐름의 모양을 같이 볼게요.",
      how: "“어떻게 하면 좋을지”를 묻는 질문이라 힘이 되는 카드와 걸림돌 카드를 가려서 행동의 힌트를 찾을게요.",
      mind: "“마음”을 묻는 질문이라 마음을 보여 주는 자리와 그 카드의 감정 키워드에 집중할게요.",
      choice: "선택을 묻는 질문이라 각 선택지 쪽 카드의 기운을 비교할게요.",
      outcome: "앞으로의 흐름을 묻는 질문이라 시간 순서대로 기운이 밝아지는지 어두워지는지 볼게요.",
    }[an.q.type];
    if (typeLine) l.push(typeLine);
    if (an.q.type === "choice" && sp.key !== "seesaw") l.push(`<span class="nav-dim">선택 질문은 “시소” 스프레드로 뽑으면 두 길을 나란히 비교할 수 있어요.</span>`);
    if (an.q.type === "mind" && !open.some((c) => ["other", "viewOther", "self"].includes(c.roleKey)) && !["relationship", "love7"].includes(sp.key)) l.push(`<span class="nav-dim">상대 마음은 “관계운”이나 “연애 7장” 스프레드에 상대 자리가 따로 있어요. 이번엔 현재·숨은 영향 자리로 짐작해 볼게요.</span>`);
    steps.push({ title: "질문 읽기", html: l.join("<br>"), mood: "think" });
  }

  // 2. 카드마다
  for (const i of open) {
    const pos = i.pos;
    const desc = (i.role ? i.role.desc : (pos.hint || "").replace(/\s*\(.*?\)/g, ""));
    const head = sp.key === "yearly" && i.roleKey === "month" ? `${pos.name.replace("의 흐름", "")}` : pos.name;
    let h = desc ? `${b(head)} 자리는 ${esc(josa(desc, "을", "를"))} 보여 줘요.<br>` : "";
    h += `여기에는 ${b(i.card.ko)} ${i.dir}이 나왔어요.`;
    if (i.major) h += ` 메이저 카드라 이 자리의 무게가 커요.`;
    else if (i.court) h += ` 인물 카드라 실제 사람이나 그 사람의 태도로 읽어도 좋아요.`;
    h += `<div class="nav-kws">${i.top.map((w) => `<span class="kw ${i.rev ? "kw-rev" : "kw-up"}">${esc(w)}</span>`).join("")}${i.list.length > 4 ? `<span class="nav-dim">외 ${i.list.length - 4}개</span>` : ""}</div>`;
    h += esc(i.role ? i.role.say(i.a, i.b) : `${q(i.a)}, ${q(i.b)} 같은 모습을 이 자리에 비춰 읽어 보세요.`);
    // 어조 판단
    const block = BLOCK_ROLES.has(i.roleKey);
    const tone = i.tone >= 0.35 ? "up" : i.tone <= -0.35 ? "down" : "mix";
    const remark = block
      ? { up: "걸림돌 자리에 밝은 키워드가 나왔어요. 좋은 것도 지나치면 발목을 잡는다는 뜻으로 읽어 보세요.", down: "무엇이 걸림돌인지 분명하게 드러나 있어요. 이름이 붙으면 다루기도 쉬워져요.", mix: "걸림돌의 무게가 아주 크진 않아요. 마음먹기에 따라 넘을 수 있는 정도예요." }[tone]
      : { up: pick(["이 자리에 힘을 실어 주는 카드예요.", "이 자리에서는 반가운 카드예요.", "밝은 키워드가 많아 이 자리를 든든하게 받쳐 줘요."]),
        down: pick(["이 자리에서는 조심하라는 신호로 읽어요.", "여기서는 한 번 멈춰 점검하라는 신호예요.", "어두운 키워드가 많아 이 자리는 신경 써서 봐야 해요."]),
        mix: pick(["좋은 면과 조심할 면이 함께 있어요. 주변 카드가 어느 쪽인지 정해 줘요.", "밝음과 어두움이 섞인 카드예요. 질문 상황에 더 가까운 쪽을 골라 읽어 보세요."]) }[tone];
    h += `<br><span class="nav-dim">타곰이 판단: ${remark}</span>`;
    const extra = [linkLine(an.cards[i.k]), tone === "mix" ? splitLine(i) : "", flipLine(i), suitFitLine(i, an.q)].filter(Boolean);
    if (extra.length) h += `<div class="nav-more">${extra.join("<br>")}</div>`;
    if (an.q.topic && i.topical.length) {
      const tw = i.topical.filter((w) => w !== i.a && w !== i.b).slice(0, 2);
      if (tw.length) h += `<br>${esc(an.q.area)} 쪽으로 보면 ${tw.map((w) => esc(q(w))).join(", ")}도 눈여겨볼 말이에요.`;
    }
    if (sp.key === "yesno" && i.k === 0 && revOn) h += `<br>정방향이면 예, 역방향이면 아니오로 정한 배열이니 답은 ${b(i.rev ? "아니오" : "예")}예요.`;
    if (i.rev && i.card.revNeg) h += `<br><span class="nav-dim">이 카드는 역방향을 부정적으로 읽을 때 ${i.card.revNeg.slice(0, 3).map(q).join(", ")} 쪽으로 따로 정리돼 있어요. 주변 카드 분위기를 보고 골라 읽어 보세요.</span>`;
    h += `<div class="nav-ask">🤔 ${esc(q(i.a))} — 지금 내 상황에서 이 말에 해당하는 건 뭘까요?</div>`;
    steps.push({ title: `${i.k + 1}. ${pos.name}`, html: h, mood: tone === "down" ? "think" : "talk", focus: i.k });
  }

  if (!open.length) return steps;

  // 3. 카드끼리 잇기
  const link = linkSteps(sp, all, revOn);
  steps.push(...link);

  // 3-2. 타곰이의 판단 (추론 결과와 근거)
  const jd = judgmentHTML(an);
  if (jd) steps.push({ title: question ? "질문에 대한 타곰이의 판단" : "타곰이의 판단", html: jd, mood: "cast" });

  // 3-3. 종합 풀이 (이야기처럼 이어 읽기)
  if (open.length >= 2) steps.push({ title: "타곰이의 종합 풀이", html: narrativeHTML(an, rnd), mood: "talk" });

  // 4. 전체 분위기
  steps.push({ title: "전체 분위기", html: overview(open, revOn, items.length), mood: "talk" });

  // 5. 마무리
  steps.push({ title: "타곰이의 한마디", html: closing(sp, all, open, question), mood: "cast" });
  return steps;
}

// ---------------------------------------------------------------- 카드끼리 잇기
function chain(list) {
  return list.map((i) => `${b(i.pos.name)} ${esc(q(i.a))}`).join(" → ");
}

function trend(list, revOn) {
  if (!revOn || list.length < 2) return "";
  const r = list.map((i) => i.rev);
  const first = r[0], last = r[r.length - 1];
  if (r.every((x) => !x)) return "모든 카드가 정방향이라 기운이 막힘 없이 이어지는 흐름이에요.";
  if (r.every((x) => x)) return "모든 카드가 역방향이에요. 기운이 막히거나 안으로 웅크린 흐름이니, 역방향 키워드를 경고등으로 삼아 하나씩 풀어 보세요.";
  if (first && !last) return "역방향에서 정방향으로 바뀌는 흐름이에요. 꼬였던 일이 뒤로 갈수록 바로 서는 모습이에요.";
  if (!first && last) return "정방향에서 역방향으로 바뀌는 흐름이에요. 처음엔 순조롭다가 뒤로 갈수록 꼬일 수 있으니 미리 대비해 두세요.";
  return "정방향과 역방향이 섞여 있어요. 역방향이 나온 자리가 특히 손봐야 할 곳이에요.";
}

function same(a, b) {
  if (a.card.id === b.card.id) return "같은 카드";
  if (a.major && b.major) return "둘 다 메이저";
  if (!a.major && !b.major && a.card.suit === b.card.suit) return `같은 ${SUIT[a.card.suit].name}`;
  return "";
}

function compareLine(x, y, label) {
  const s = same(x, y);
  if (s === "둘 다 메이저") return `${label}: ${B(x.card.ko, "과", "와")} ${b(y.card.ko)} — 둘 다 메이저라 무게는 비슷해요. ${Q(x.a, "과", "와")} ${Q(y.a)}를 나란히 놓고 같은 점과 다른 점을 찾아보세요.`;
  return s
    ? `${label}: ${B(x.card.ko, "과", "와")} ${b(y.card.ko)} — ${P(s, "이라", "라")} 결이 비슷해요.`
    : `${label}: ${B(x.card.ko, "과", "와")} ${b(y.card.ko)} — 결이 달라요. ${Q(x.a, "과", "와")} ${Q(y.a)} 사이의 차이를 짚어 보세요.`;
}

function linkSteps(sp, all, revOn) {
  const at = (k) => all[k] || null;
  const got = (...ks) => ks.every((k) => all[k]);
  const out = [];
  const add = (title, lines, focus) => { if (lines.length) out.push({ title, html: lines.join("<br>"), mood: "think", focus }); };

  switch (sp.key) {
    case "basic":
    case "three-time": {
      const list = [0, 1, 2].map(at).filter(Boolean);
      if (list.length >= 2) add("흐름 잇기", [chain(list), trend(list, revOn)].filter(Boolean));
      break;
    }
    case "three-advice":
      if (got(1, 2)) add("흐름 잇기", [`걸림돌인 ${Q(at(1).a, "을", "를")} 넘어서는 열쇠가 조언의 ${Q(at(2).a)}${hasJong(at(2).a) ? "이에요" : "예요"}. 두 말을 한 문장으로 이어 보세요.`, `예) “${esc(at(1).a)}” 대신 “${esc(at(2).a)}”`]);
      break;
    case "monthly": {
      const list = [0, 1, 2].map(at).filter(Boolean);
      const l = [];
      if (list.length >= 2) l.push(chain(list), trend(list, revOn));
      if (got(3, 4)) l.push(`변수인 ${Q(at(3).a, "이", "가")} 끼어들 때 이달의 조언 ${Q(at(4).a, "을", "를")} 떠올리세요.`);
      add("한 달 흐름 잇기", l.filter(Boolean));
      break;
    }
    case "seesaw": {
      const l = [];
      const side = (f, r) => [at(f), at(r)].filter(Boolean);
      const A = side(1, 2), B = side(3, 4);
      const score = (s) => s.filter((i) => !i.rev).length;
      if (A.length && B.length) {
        l.push(`A: ${A.map((i) => `${b(i.card.ko)} ${i.dir}`).join(" → ")}`);
        l.push(`B: ${B.map((i) => `${b(i.card.ko)} ${i.dir}`).join(" → ")}`);
        if (revOn) {
          const sa = score(A), sb = score(B);
          if (sa > sb) l.push("A 쪽에 정방향이 더 많아 상대적으로 막힘이 적어 보여요.");
          else if (sb > sa) l.push("B 쪽에 정방향이 더 많아 상대적으로 막힘이 적어 보여요.");
          else l.push("두 쪽의 정·역방향 비율이 같아요. 결과 카드의 키워드를 기준으로 비교해 보세요.");
        }
        if (got(2, 4)) l.push(`결과만 놓고 보면 A ${esc(q(at(2).a))} ↔ B ${esc(q(at(4).a))}. 어느 쪽 결과가 내가 바라는 모습에 더 가까운가요?`);
      }
      if (at(0)) l.push(`출발점 카드 ${b(at(0).card.ko)}의 ${Q(at(0).a, "을", "를")} 기억하고 두 길을 비교해 보세요.`);
      add("두 선택 비교하기", l);
      break;
    }
    case "relationship":
    case "love7": {
      const l = [];
      if (got(0, 1)) l.push(compareLine(at(0), at(1), "나와 상대의 마음"));
      if (sp.key === "relationship") {
        if (got(2, 1)) l.push(compareLine(at(2), at(1), "내가 보는 상대 ↔ 실제 상대 마음"));
        if (got(3, 0)) l.push(compareLine(at(3), at(0), "상대가 보는 나 ↔ 실제 내 마음"));
        if (got(5, 6)) l.push(`장애물 ${Q(at(5).a, "을", "를")} 숨은 조력 ${Q(at(6).a, "으로")} 풀어 가는 그림을 그려 보세요.`);
        const list = [7, 8].map(at).filter(Boolean);
        if (list.length === 2) l.push(chain(list));
      } else {
        if (got(3, 4)) l.push(`강점 ${Q(at(3).a, "으로")} 약점 ${Q(at(4).a, "을", "를")} 감싸 줄 수 있는지 살펴보세요.`);
      }
      add("두 사람 비교하기", l);
      break;
    }
    case "yearly": {
      const months = all.slice(0, 12).filter(Boolean);
      const l = [];
      const big = months.filter((i) => i.major).map((i) => i.pos.name.replace("의 흐름", ""));
      const slow = revOn ? months.filter((i) => i.rev).map((i) => i.pos.name.replace("의 흐름", "")) : [];
      if (big.length) l.push(`메이저 카드가 나온 달: ${b(big.join(", "))} — 굵직한 일이나 전환점이 생기기 쉬운 달이에요.`);
      if (slow.length) l.push(`역방향이 나온 달: ${b(slow.join(", "))} — 속도를 조절하고 점검하면 좋은 달이에요.`);
      const seasons = [["봄", [2, 3, 4]], ["여름", [5, 6, 7]], ["가을", [8, 9, 10]], ["겨울", [11, 0, 1]]];
      for (const [name, idx] of seasons) {
        const cs = idx.map(at).filter(Boolean);
        const cnt = {};
        cs.forEach((i) => { if (!i.major) cnt[i.card.suit] = (cnt[i.card.suit] || 0) + 1; });
        const topS = Object.entries(cnt).find(([, v]) => v >= 2);
        if (topS) l.push(`${name}(${idx.map((m) => m + 1).join("·")}월)에는 ${P(SUIT[topS[0]].name, "이", "가")} 모여 ${SUIT[topS[0]].theme} 쪽 일이 많아 보여요.`);
      }
      if (at(12)) l.push(`총운 ${b(at(12).card.ko)}의 ${Q(at(12).a, "을", "를")} 한 해의 기준으로 삼으세요.`);
      add("열두 달 훑어보기", l);
      break;
    }
    case "celtic": {
      const l = [];
      if (got(0, 1)) l.push(`중심 매듭: 지금의 ${Q(at(0).a, "과", "와")} 엇갈리는 ${Q(at(1).a)}. 이 둘의 긴장이 질문의 핵심이에요.`);
      const tl = [3, 0, 5].map(at).filter(Boolean);
      if (tl.length >= 2) l.push(`시간 흐름: ${chain(tl)}`);
      if (got(2, 4)) l.push(`뿌리(${esc(q(at(2).a))})와 바라는 것(${esc(q(at(4).a))})이 같은 방향인지 보세요. 다르면 속마음과 목표가 엇갈리는 거예요.`);
      if (got(6, 7)) l.push(`나의 태도 ${esc(q(at(6).a))} ↔ 주변 ${esc(q(at(7).a))}: 내가 보는 나와 주변 상황이 맞물리는지 확인해 보세요.`);
      if (got(4, 9)) {
        const s = revOn ? (at(4).rev === at(9).rev ? "방향이 같아 바라는 쪽으로 흘러가는 모습이에요." : "방향이 달라 바라는 것과 결과 사이에 틈이 있어요.") : "";
        l.push(`바라는 것과 최종 결과: ${b(at(4).card.ko)} ↔ ${b(at(9).card.ko)}. ${s}`);
      }
      add("켈틱 크로스 잇기", l);
      break;
    }
    case "horseshoe": {
      const l = [];
      const tl = [0, 1, 6].map(at).filter(Boolean);
      if (tl.length >= 2) l.push(`흐름: ${chain(tl)}`, trend(tl, revOn));
      if (got(3, 5)) l.push(`장애물 ${Q(at(3).a, "을", "를")} 넘을 열쇠가 조언의 ${Q(at(5).a)}${hasJong(at(5).a) ? "이에요" : "예요"}.`);
      if (at(2)) l.push(`숨은 영향 ${Q(at(2).a, "은", "는")} 결과를 바꾸는 변수가 될 수 있어요.`);
      add("흐름 잇기", l.filter(Boolean));
      break;
    }
    case "bonecrusher": {
      const l = [];
      if (got(0, 1)) l.push(`겉: ${esc(q(at(0).a))} / 속: ${esc(q(at(1).a))}. 내가 고민한다고 생각한 것과 진짜 문제가 다를 수 있어요.`);
      if (got(2, 4)) l.push(`함정 ${Q(at(2).a, "과", "와")} 깨야 할 틀 ${Q(at(4).a, "은", "는")} 한 쌍이에요. 둘을 같이 내려놓아야 해요.`);
      if (got(5, 6)) l.push(`돌파구 ${Q(at(5).a, "을", "를")} 실행하면 결말 ${esc(q(at(6).a))}의 모습도 달라질 수 있어요.`);
      add("뼈 때리는 정리", l);
      break;
    }
    case "kind": {
      const l = [];
      if (got(0, 2)) l.push(`지금 마음은 ${Q(at(0).a, "이지만", "지만")}, 나에게는 ${Q(at(2).a, "이라는", "라는")} 강점이 있어요.`);
      if (got(3, 4)) l.push(`${Q(at(3).a, "을", "를")} 실천하면 ${Q(at(4).a, "이라는", "라는")} 변화로 이어질 거예요.`);
      add("다정한 정리", l);
      break;
    }
    case "yesno":
      if (got(0, 2)) add("흐름 잇기", [`답 카드 ${b(at(0).card.ko)} 다음에는 ${esc(q(at(2).a))} 같은 흐름이 이어져요.`]);
      break;
    default:
      break;
  }
  return out;
}

// ---------------------------------------------------------------- 전체 분위기
function overview(open, revOn, total) {
  const n = open.length;
  const major = open.filter((i) => i.major).length;
  const rev = open.filter((i) => i.rev).length;
  const court = open.filter((i) => i.court).length;
  const suits = { w: 0, c: 0, s: 0, p: 0 };
  open.forEach((i) => { if (i.card.suit in suits) suits[i.card.suit]++; });
  const top = Object.entries(suits).sort((x, y) => y[1] - x[1]).filter(([, v]) => v > 0);
  const nums = {};
  open.forEach((i) => { if (!i.major && i.card.num <= 10) nums[i.card.num] = (nums[i.card.num] || 0) + 1; });
  const lines = [];
  lines.push(`펼친 ${n}장 중 메이저 ${major}장, 마이너 ${n - major}장${revOn ? `, 역방향 ${rev}장` : ""}이에요.`);
  if (n >= 3) {
    if (major / n >= 0.5) lines.push("메이저 카드가 절반을 넘어요. 내 힘만으로 움직이기 어려운 큰 흐름이나 중요한 전환점이 걸린 일이에요.");
    else if (major === 0) lines.push("메이저 카드가 없어요. 일상 속에서 내 선택과 행동으로 충분히 바꿀 수 있는 일이에요.");
  }
  if (top.length && n >= 3 && top[0][1] >= 2 && top[0][1] >= Math.ceil(n * 0.4)) {
    const s = SUIT[top[0][0]];
    lines.push(`${P(s.name, "이", "가")} ${top[0][1]}장으로 가장 많아요. ${P(s.theme, "이", "가")} 이번 리딩의 주제에 가까워요.`);
  }
  const missing = n >= 6 ? Object.entries(suits).filter(([, v]) => v === 0).map(([k]) => SUIT[k]) : [];
  if (missing.length === 1) lines.push(`${P(missing[0].name, "이", "가")} 한 장도 없어요. ${missing[0].theme} 쪽이 놓치고 있는 부분일 수 있어요.`);
  if (court >= 2) lines.push(`인물 카드가 ${court}장이에요. 사람이 이 일의 열쇠를 쥐고 있을 수 있어요.`);
  const rep = Object.entries(nums).filter(([, v]) => v >= 2);
  if (rep.length) lines.push(`같은 숫자가 반복돼요(${rep.map(([k, v]) => `${k === "1" ? "에이스" : k} ${v}장`).join(", ")}). 같은 단계의 일이 여러 곳에서 겹쳐 일어나고 있어요.`);
  if (revOn && n >= 3) {
    const r = rev / n;
    if (r >= 0.6) lines.push("역방향이 많아요. 지금은 밀어붙이기보다 멈춰서 점검할 때예요.");
    else if (r === 0) lines.push("모두 정방향이에요. 기운이 막힘 없이 바깥으로 흐르고 있어요.");
  }
  if (n < total) lines.push(`<span class="nav-dim">아직 ${total - n}장을 안 뒤집었어요.</span>`);
  return lines.join("<br>");
}

// ---------------------------------------------------------------- 마무리
const KEY_ROLES = ["advice", "breakthrough", "core", "yearCore", "outcome", "future", "answer", "present"];

function closing(sp, all, open, question) {
  let key = null;
  for (const r of KEY_ROLES) { key = open.find((i) => i.roleKey === r); if (key) break; }
  key = key || open[0];
  const lines = [];
  lines.push(`오늘 꼭 기억할 카드는 ${b(key.pos.name)}의 ${B(key.card.ko, "이에요", "예요")}.`);
  lines.push(`기억할 말: <span class="kw ${key.rev ? "kw-rev" : "kw-up"}">${esc(key.a)}</span>`);
  const asks = [];
  const pick = open.filter((i) => i !== key).slice(0, 2);
  for (const i of [key, ...pick]) asks.push(`${esc(q(i.b))} — ${esc(i.pos.name)} 자리에서 이 말이 가리키는 건 무엇일까요?`);
  lines.push(`<div class="nav-ask">🤔 스스로에게 물어보세요<br>${asks.map((a) => `· ${a}`).join("<br>")}</div>`);
  lines.push(question
    ? `${esc(q(question))}에 대한 답은 결국 내 마음이 정해요. 떠오른 생각을 메모에 남겨 두면 다음 리딩 때 큰 도움이 돼요.`
    : `떠오른 생각을 메모에 남겨 두면 다음 리딩 때 큰 도움이 돼요.`);
  return lines.join("<br>");
}

/** 안내 전체를 메모용 글로 */
export function guideText(steps) {
  return steps.map((s) => {
    const t = s.html
      .replace(/<br\s*\/?>/g, "\n")
      .replace(/<(div|p)\b/g, "\n<$1")
      .replace(/<div class="nav-kws">([\s\S]*?)<\/div>/g, (m, inner) => "[" + inner.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() + "]\n")
      .replace(/<\/div>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/\n{2,}/g, "\n").trim();
    return `■ ${s.title}\n${t}`;
  }).join("\n\n");
}

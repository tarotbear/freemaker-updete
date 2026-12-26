// 타곰이와 대화: 사용자가 적은 말을 규칙으로 알아듣고, 이번 리딩의 분석 결과로 답한다.
// 옛날식 대화 프로그램처럼 "의도 찾기 → 규칙 답변 → 못 알아들으면 되묻기" 순서로 움직인다.

import { analyze, toneOf } from "./engine.js";
import { TOPICS } from "./lexicon.js";
import {
  esc, q, b, B, Q, hasJong, verdictHTML, shapeHTML, paceHTML, adviceHTML, mindHTML, outcomeHTML, choiceHTML, reasonsHTML, toneWord, find,
  narrativeHTML, flipLine, splitLine, linkLine, monthsHTML,
} from "./talk.js";

const cardRef = (c) => `${b(c.pos.name)}의 ${b(c.card.ko)}${c.rev ? "(역)" : ""}`;
const list = (arr, n = 3) => arr.slice(0, n).map((w) => esc(q(w))).join(", ");
/** 따옴표 목록 + 마지막 말 받침에 맞춘 조사 */
const listP = (arr, n, a, c) => list(arr, n) + (hasJong(arr.slice(0, n).pop() || "") ? a : c);

function explainCard(an, c) {
  const l = [`${cardRef(c)} — ${toneWord(c.tone)}이에요.`];
  l.push(`<div class="nav-kws">${c.list.map((w) => `<span class="kw ${c.rev ? "kw-rev" : "kw-up"}">${esc(w)}</span>`).join("")}</div>`);
  if (c.bright.length && c.dark.length) l.push(`밝은 쪽 ${list(c.bright, 2)}, 어두운 쪽 ${listP(c.dark, 2, "이", "가")} 함께 있어요. 이 자리에서는 주변 카드 분위기를 보고 골라 읽어요.`);
  if (an.q.topic && c.topical.length) l.push(`${esc(an.q.area)} 쪽으로는 ${listP(c.topical, 2, "이", "가")} 가까워요.`);
  const more = [linkLine(c), flipLine(c)].filter(Boolean);
  if (more.length) l.push(`<div class="nav-more">${more.join("<br>")}</div>`);
  return l.join("");
}

const INTENTS = [
  { key: "hello", re: /^(안녕|하이|헬로|반가|ㅎㅇ)/ },
  { key: "thanks", re: /(고마|감사|땡큐|ㄳ|ㄱㅅ)/ },
  { key: "who", re: /(너는? ?누구|이름이 ?뭐|넌 ?뭐야|정체)/ },
  { key: "why", re: /(왜|이유|근거|어째서)/ },
  { key: "when", re: /(언제|몇 ?월|며칠|얼마나 ?걸|시기|타이밍|빨리|곧)/ },
  { key: "how", re: /(어떻게 ?(하면|해야|해|할까)|방법|조언|뭘 ?해야|무엇을 ?해야|어떡|해야 ?(할|하나|돼))/ },
  { key: "mind", re: /(속마음|상대.*마음|사람.*(마음|생각)|마음이 ?어때|생각하|좋아하|관심 ?있)/ },
  { key: "danger", re: /(조심|주의|위험|걱정|나쁜|안 ?좋은|최악)/ },
  { key: "good", re: /(좋은 ?점|희망|긍정|장점|잘 ?되|최선|좋은 ?거)/ },
  { key: "choice", re: /(\b[AB]\b|어느 ?쪽|어떤 ?게 ?나|고를)/ },
  { key: "outcome", re: /(결과|어떻게 ?될|결말|앞으로|미래|끝은)/ },
  { key: "yesno", re: /(될까|할까|있을까|맞을까|괜찮을까|좋을까|가능|되나|될 ?수|해도 ?(될|돼|되)|예야|아니야|맞아)/ },
  { key: "flow", re: /(흐름|전체|요약|정리|한마디)/ },
];

/**
 * @param an    analyze() 결과
 * @param text  사용자가 적은 말
 * @param ctx   { CARD, items, sp, opts } — 주제를 바꿔 다시 읽을 때 쓴다
 * @returns { html, mood, focus?, analysis? }
 */
export function reply(an, text, ctx = {}) {
  const r = replyRaw(an, text, ctx);
  if (!r.html || !r.html.replace(/<[^>]+>/g, "").trim()) {
    return { html: `그 부분을 보여 주는 카드가 아직 없거나 안 뒤집혔어요. 대신 지금까지의 기운을 모아 보면…<br>${verdictHTML(an)}`, mood: "think" };
  }
  return r;
}

function replyRaw(an, text, ctx) {
  const t = (text || "").trim();
  if (!t) return { html: "궁금한 걸 적어 주세요. 예) “언제쯤?”, “어떻게 해야 해?”, “3번 카드는?”", mood: "think" };
  if (!an.open.length) return { html: "아직 뒤집은 카드가 없어요. 카드를 뒤집으면 같이 이야기해요!", mood: "wave" };

  // 0) 주제를 바꿔서 묻는 경우: 그 주제로 다시 분석
  for (const [key, T] of Object.entries(TOPICS)) {
    if (key !== an.q.topic && T.q.test(t) && /(쪽|으로 ?보|로 ?보|관점|기준|으로 ?다시|로 ?다시)/.test(t) && ctx.CARD) {
      const an2 = analyze(ctx.sp, ctx.items, ctx.CARD, { ...ctx.opts, roles: an.roles, topic: key });
      const l = [`${B(T.name, "으로", "로")} 다시 읽어 볼게요.`];
      for (const c of an2.open) l.push(`${cardRef(c)} — ${list([...new Set([...c.topical, c.a, c.b])], 2)}`);
      l.push(verdictHTML(an2));
      return { html: l.join("<br>"), mood: "cast", analysis: an2 };
    }
  }

  // 1) 카드 번호
  const num = t.match(/(\d+)\s*(번|째)/) || ordinal(t, an.cards.length);
  if (num) {
    if (Number(num[1]) < 1) return { html: `카드 번호는 1번부터 ${an.cards.length}번까지예요.`, mood: "think" };
    const c = an.cards[Number(num[1]) - 1];
    if (c) return { html: explainCard(an, c), mood: c.tone < -0.35 ? "think" : "talk", focus: c.k };
    if (an.cards.length >= Number(num[1])) return { html: `${num[1]}번 카드는 아직 안 뒤집었어요.`, mood: "think" };
    return { html: `이번 배열은 ${an.cards.length}장이라 ${num[1]}번 카드는 없어요.`, mood: "think" };
  }

  // 2) 카드 이름
  // 한 글자 이름(해·달·탑·힘·별)은 ‘해 카드’, ‘별은?’처럼 카드를 가리킬 때만 알아듣는다
  for (const c of an.open) {
    const name = c.card.ko;
    const re = name.length >= 2 ? new RegExp(name.replace(/ /g, "\\s*")) : new RegExp(`^${name}\\s*\\??$|(^|\\s)${name}\\s*카드|(^|\\s)${name}(은|는)\\s*\\??$`);
    if (re.test(t)) return { html: explainCard(an, c), mood: "talk", focus: c.k };
  }

  // 2-2) 자세히 · 반대 면 · 최고/최악 · 총평
  const focusCard = ctx.focus != null ? an.cards[ctx.focus] : null;
  if (/(자세히|더 ?알려|설명해|풀어 ?줘|구체적)/.test(t)) {
    if (focusCard) return { html: explainCard(an, focusCard) + (splitLine(focusCard) ? `<br>${splitLine(focusCard)}` : ""), mood: "talk", focus: focusCard.k };
    return { html: narrativeHTML(an), mood: "talk" };
  }
  if (/(정방향이(었|라)면|역방향이(었|라)면|뒤집(으면|히면|혔다면)|반대 ?면|반대로)/.test(t)) {
    const c = focusCard || an.open.find((x) => x.role === "outcome" || x.role === "future") || an.open[0];
    if (c?.flip?.length) return { html: `${b(c.pos.name)}의 ${b(c.card.ko)}${c.rev ? "가 정방향이었다면" : "가 뒤집혔다면"} ${list(c.flip, 4)} 쪽이었을 거예요.<br>${flipLine(c)}`, mood: "think", focus: c.k };
  }
  if (/(제일|가장|최고|베스트).*(좋|밝|힘)/.test(t)) {
    const c = an.pros[0];
    return c ? { html: `이번 배열에서 가장 힘이 되는 카드는 이거예요.<br>${explainCard(an, c)}`, mood: "cast", focus: c.k } : { html: "눈에 띄게 밝은 카드는 없어요. 대신 각 카드에서 밝은 키워드를 하나씩 골라 보세요.", mood: "think" };
  }
  if (/(제일|가장|최악|워스트).*(나쁜|안 ?좋|어두|위험)|최악/.test(t)) {
    const c = an.cons[0];
    return c ? { html: `가장 조심할 카드는 이거예요.<br>${explainCard(an, c)}`, mood: "think", focus: c.k } : { html: "뚜렷하게 어두운 카드는 없어요.", mood: "talk" };
  }
  if (/(총평|요약|종합|정리|한마디|전체|풀이)/.test(t)) return { html: narrativeHTML(an) + (monthsHTML(an) ? `<div class="nav-more">${monthsHTML(an)}</div>` : ""), mood: "talk" };
  if (/(점수|확률|퍼센트|%|몇 ?프로)/.test(t)) {
    const v = an.verdict;
    return { html: `타곰이 저울의 눈금은 ${b((v.score >= 0 ? "+" : "") + v.score.toFixed(2))}이에요 (−1 아니오 ~ +1 예). 확률이라기보다 카드 기운이 기운 정도예요.<br>${verdictHTML(an)}`, mood: "think" };
  }

  // 3) 의도
  const hit = INTENTS.find((x) => x.re.test(t));
  switch (hit?.key) {
    case "hello": return { html: "안녕하세요! 마법사 곰 타곰이예요. 이번 카드에 대해 무엇이든 물어보세요.", mood: "wave" };
    case "thanks": return { html: pickBy(t, ["천만에요! 떠오른 생각은 메모에 꼭 남겨 두세요.", "도움이 됐다니 기뻐요. 카드는 길잡이일 뿐, 정답은 내 안에 있어요.", "언제든 불러 주세요. 타곰이는 여기 있을게요!"]), mood: "cast" };
    case "who": return { html: "저는 타곰이 연구소의 마법사 곰 타곰이예요. 인터넷 없이 휴대폰 안에서, 연구소 키워드와 자리·방향·흐름 규칙만으로 추론해요. 그래서 답마다 근거 카드를 보여 드릴 수 있어요.", mood: "wave" };
    case "why": return { html: `타곰이는 이렇게 판단했어요.<br>${verdictHTML(an)}`, mood: "think" };
    case "when": return { html: `${paceHTML(an)}<br>${shapeHTML(an)}`, mood: "think" };
    case "how": return { html: adviceHTML(an), mood: "cast" };
    case "mind": return { html: mindHTML(an), mood: "talk" };
    case "danger": {
      const c = an.cons;
      if (!c.length) return { html: "뚜렷하게 어두운 카드는 없어요. 다만 방심만은 금물이에요.", mood: "talk" };
      return { html: `조심할 곳은 여기예요.<br>${c.map((x) => `➖ ${cardRef(x)} — ${list(x.dark, 3)}`).join("<br>")}`, mood: "think", focus: c[0].k };
    }
    case "good": {
      const c = an.pros;
      if (!c.length) return { html: "눈에 띄게 밝은 카드는 없어요. 그래도 각 카드에서 밝은 키워드를 하나씩 찾아보면 힘이 돼요.", mood: "talk" };
      return { html: `힘이 되는 곳은 여기예요.<br>${c.map((x) => `➕ ${cardRef(x)} — ${list(x.bright, 3)}`).join("<br>")}`, mood: "cast", focus: c[0].k };
    }
    case "choice": if (an.choice) return { html: choiceHTML(an), mood: "think" }; break;
    case "outcome": return { html: [outcomeHTML(an), shapeHTML(an)].filter(Boolean).join("<br>"), mood: "talk" };
    case "yesno": return { html: verdictHTML(an), mood: "cast" };
    case "flow": return { html: [shapeHTML(an), verdictHTML(an)].filter(Boolean).join("<br>"), mood: "talk" };
    default: break;
  }

  // 4) 사용자의 말과 겹치는 키워드 찾기 (예: "요즘 너무 불안해" → ‘불안’이 든 카드)
  const words = t.replace(/[^가-힣a-zA-Z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length >= 2)
    .map((w) => w.replace(/(이야|이에요|예요|해요|하다|해서|해|한|하고|이|가|을|를|은|는|도|만|요)$/, "")).filter((w) => w.length >= 2);
  for (const w of words) {
    for (const c of an.open) {
      const kw = c.list.find((k) => k.includes(w));
      if (kw) {
        const tone = toneOf(kw);
        const tail = tone > 0 ? "그 마음을 살려 보라는 신호로 읽어 볼 수 있어요." : tone < 0 ? "그 마음이 지금 이 자리에 걸려 있다는 뜻이에요. 너무 혼자 끌어안지 마세요." : "그 말이 이 자리에서 어떤 의미인지 천천히 떠올려 보세요.";
        return { html: `${Q(w, "이라고", "라고")} 하셨죠. 카드 중에서는 ${cardRef(c)}에 ${esc(q(kw))}${hasJong(kw) ? "이" : "가"} 있어요. ${tail}`, mood: tone < 0 ? "think" : "talk", focus: c.k };
      }
    }
  }

  // 5) 감정 말: 마음을 먼저 받아 주고, 도움이 될 카드를 짚는다
  const FEEL_DOWN = /(불안|걱정|무서|두려|힘들|힘드|지쳐|지친|슬프|슬퍼|우울|외로|화나|화가|짜증|답답|막막|속상|괴로|서운|억울|초조|떨려|겁나)/;
  const FEEL_UP = /(기뻐|기쁘|설레|행복|신나|좋아|기대돼|기대 ?돼|두근)/;
  const down = t.match(FEEL_DOWN), up = t.match(FEEL_UP);
  if (down || up) {
    if (down) {
      const help = find(an, "advice", "breakthrough", "helper", "strength", "bright") || an.pros[0];
      const l = [pickBy(t, ["그런 마음이 드는군요. 이야기해 줘서 고마워요.", "많이 마음이 쓰였겠어요. 타곰이가 같이 볼게요.", "그 마음, 카드 앞에서는 숨기지 않아도 괜찮아요."])];
      if (help) l.push(`이번 카드 중 기댈 곳은 ${cardRef(help)}${hasJong(help.rev ? "역" : help.card.ko) ? "이에요" : "예요"}. ${list(help.bright.length ? help.bright : [help.a, help.b], 2)} — 이 말을 오늘의 작은 버팀목으로 삼아 보세요.`);
      const worst = an.cons[0];
      if (worst) l.push(`<span class="nav-dim">마음을 무겁게 하는 쪽은 ${cardRef(worst)}의 ${list(worst.dark, 2)} 같아요. 이건 지나가는 신호이지 정해진 결말이 아니에요.</span>`);
      return { html: l.join("<br>"), mood: "talk", focus: help?.k };
    }
    const best = an.pros[0];
    return { html: `좋은 기분이 전해져요! ${best ? `카드에서도 ${cardRef(best)}의 ${listP(best.bright, 2, "이", "가")} 그 마음을 받쳐 주고 있어요.` : "그 마음을 그대로 간직해 보세요."}`, mood: "cast", focus: best?.k };
  }

  // 6) 못 알아들었을 때
  return {
    html: `음… ${esc(q(t.length > 20 ? t.slice(0, 20) + "…" : t))}는 타곰이가 아직 잘 못 알아들었어요.<br>이렇게 물어봐 주세요: “언제쯤?”, “어떻게 해야 해?”, “결과는?”, “왜 그렇게 봤어?”, “조심할 점은?”, “상대 마음은?”, “2번 카드는?”, “연애 쪽으로 보면?”`,
    mood: "think",
  };
}

// "첫 번째 카드", "둘째 카드", "마지막 카드는?" → 카드 번호. ‘두 번째 만남’ 같은 말은 카드로 보지 않는다.
const ORD = { 첫: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 열한: 11, 열두: 12, 열세: 13 };
const ORD_RE = new RegExp(`(^|\\s)(${Object.keys(ORD).sort((x, y) => y.length - x.length).join("|")}|마지막|맨 ?끝)\\s*(번째|째)?\\s*((카드|자리|장)|(은|는)?\\s*\\?*$)`);
function ordinal(t, total) {
  const m = t.match(ORD_RE);
  if (!m || (!m[5] && !m[3])) return null;
  return [m[0], String(ORD[m[2]] ?? total)];
}

function pickBy(seed, arr) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return arr[h % arr.length];
}

export const QUICK_ASKS = ["총평", "결과는?", "언제쯤?", "어떻게 해야 해?", "왜 그렇게 봤어?", "더 자세히", "조심할 점은?", "상대 마음은?"];

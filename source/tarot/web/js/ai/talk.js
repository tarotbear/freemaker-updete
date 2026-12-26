// 타곰이 말하기: 분석 결과(engine.js)를 문장으로 바꾼다. 안내와 대화가 같이 쓴다.

// ---------------------------------------------------------------- 한국어
export function hasJong(word) {
  const s = String(word).replace(/[^가-힣0-9A-Za-z]/g, "");
  const ch = s[s.length - 1];
  if (!ch) return false;
  const c = ch.charCodeAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 !== 0;
  if (/[0-9]/.test(ch)) return "013678".includes(ch);
  return false;
}
export function P(w, a, b) {
  if (a === "으로") {
    const s = String(w).replace(/[^가-힣0-9A-Za-z]/g, "");
    const c = s.charCodeAt(s.length - 1);
    const rieul = c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 === 8;
    return w + (hasJong(w) && !rieul ? "으로" : "로");
  }
  return w + (hasJong(w) ? a : b);
}
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const q = (w) => `‘${w}’`;
export const b = (s) => `<b>${esc(s)}</b>`;
/** 따옴표 키워드 + 조사 */
export const Q = (w, a, c) => esc(q(w)) + (a ? P(w, a, c).slice(String(w).length) : "");
/** 굵은 글씨 + 조사 */
export const B = (w, a, c) => b(w) + (a ? P(w, a, c).slice(String(w).length) : "");

const cardRef = (c) => `${b(c.pos.name)}의 ${b(c.card.ko)}${c.rev ? "(역)" : ""}`;
const firstOf = (arr, n = 2) => arr.slice(0, n).map((w) => esc(q(w))).join(", ");
const ye = (last) => (hasJong(last) ? "이에요" : "예요");
const listYe = (arr, n = 2) => firstOf(arr, n) + ye(arr.slice(0, n).pop() || "");
const refYe = (c) => cardRef(c) + ye(c.rev ? "역" : c.card.ko);

// ---------------------------------------------------------------- 판단 점수
export function meterHTML(score) {
  const pct = Math.round((Math.max(-1, Math.min(1, score)) + 1) * 50);
  return `<div class="nav-meter"><div class="nav-meter-bar"><i style="left:${pct}%"></i></div><div class="nav-meter-lab"><span>아니오</span><span>반반</span><span>예</span></div></div>`;
}

export function reasonsHTML(an) {
  const l = [];
  for (const c of an.pros) l.push(`➕ ${cardRef(c)} — ${firstOf(c.bright) || "밝은 기운"}`);
  for (const c of an.cons) l.push(`➖ ${cardRef(c)} — ${firstOf(c.dark) || "어두운 기운"}`);
  return l.length ? `<div class="nav-why">${l.join("<br>")}</div>` : "";
}

export function verdictHTML(an) {
  const v = an.verdict;
  const l = [];
  if (v.rule) {
    l.push(`정·역방향으로 답을 정하는 배열이라 답은 ${B(v.rule, "이에요", "예요")}.`);
    const agree = (v.rule === "예" && v.score > 0.05) || (v.rule === "아니오" && v.score < -0.05);
    l.push(agree ? "다른 카드들의 기운도 같은 쪽을 가리켜 답에 힘이 실려요." : Math.abs(v.score) <= 0.05 ? "다른 카드들의 기운은 어느 쪽으로도 기울지 않았어요." : "다만 다른 카드들의 기운은 반대쪽으로 기울어 있어요. 답은 나왔지만 과정이 순탄하지만은 않을 수 있어요.");
  } else {
    const tail = { "예": "쪽으로 뚜렷하게 기울어요.", "아마 예": "쪽으로 조금 기울어요.", "반반": "— 어느 쪽으로도 기울지 않았어요. 내 선택과 행동이 결과를 정할 여지가 커요.", "아마 아니오": "쪽으로 조금 기울어요.", "아니오": "쪽으로 뚜렷하게 기울어요." }[v.label];
    l.push(`카드들의 기운을 자리의 무게대로 모아 저울질하면 ${b(v.label)} ${tail}`);
  }
  return l.join("<br>") + meterHTML(v.score) + confidenceLine(an) + reasonsHTML(an);
}

// ---------------------------------------------------------------- 흐름 모양
const SHAPE = {
  rise: "뒤로 갈수록 기운이 밝아지는 흐름이에요. 지금이 어렵더라도 나아지는 쪽이에요.",
  fall: "뒤로 갈수록 기운이 어두워지는 흐름이에요. 미리 대비하고, 지금 가진 좋은 점을 지키는 게 관건이에요.",
  valley: "중간에 한 번 꺼졌다가 다시 올라오는 흐름이에요. 고비만 넘기면 돼요.",
  peak: "중간이 가장 밝고 끝에서 조금 내려와요. 좋은 때를 놓치지 마세요.",
  flatUp: "처음부터 끝까지 밝은 기운이 고르게 이어져요.",
  flatDown: "어두운 기운이 길게 이어져요. 서두르기보다 버티며 점검할 때예요.",
  flat: "큰 오르내림 없이 잔잔하게 이어지는 흐름이에요.",
};
export function shapeHTML(an) {
  if (!an.shape) return "";
  const dots = an.seq.map((c) => (c.tone >= 0.35 ? "☀️" : c.tone <= -0.35 ? "🌧️" : "⛅")).join(" → ");
  const names = an.sp.key === "yearly" ? "" : `<br><span class="nav-dim">${an.seq.map((c) => esc(c.pos.name)).join(" → ")}</span>`;
  return `흐름: ${dots}${names}<br>${SHAPE[an.shape]}`;
}

// ---------------------------------------------------------------- 속도
export function paceHTML(an) {
  const p = an.pace;
  const fast = p.words.filter((x) => x.pace > 0).map((x) => x.w), slow = p.words.filter((x) => x.pace < 0).map((x) => x.w);
  const uniq = (a) => [...new Set(a)];
  switch (p.label) {
    case "fast": return `속도를 알려 주는 키워드 중 빠른 쪽이 많아요(${firstOf(uniq(fast), 3)}). 일이 생각보다 빨리 움직일 수 있어요.`;
    case "bitFast": return `빠른 움직임을 뜻하는 말(${firstOf(uniq(fast), 2)})이 조금 더 많아요. 오래 끌기보다는 비교적 금방 움직이는 쪽이에요.`;
    case "slow": return `기다림과 멈춤을 뜻하는 키워드가 많아요(${firstOf(uniq(slow), 3)}). 시간이 걸리는 일이니 길게 보세요.`;
    case "bitSlow": return `느린 쪽 말(${firstOf(uniq(slow), 2)})이 조금 더 많아요. 서두르면 오히려 어긋날 수 있어요.`;
    default: return "속도를 알려 주는 키워드가 뚜렷하지 않아요. 시기는 내가 언제 움직이느냐에 달려 있어요.";
  }
}

// ---------------------------------------------------------------- 양자택일 · 엇갈림
export function choiceHTML(an) {
  const c = an.choice;
  if (!c) return "";
  const f = (x) => (x >= 0.35 ? "밝음" : x <= -0.35 ? "어두움" : "섞임");
  const line = `A 쪽 기운: ${b(f(c.A))} · B 쪽 기운: ${b(f(c.B))}`;
  return line + "<br>" + (c.pick ? `카드만 놓고 보면 ${B(c.pick, "이", "가")} 더 밝은 길이에요. 그래도 내가 바라는 결과가 어느 쪽인지가 먼저예요.` : "두 길의 기운이 비슷해요. 결과 카드의 키워드 중 내가 더 원하는 모습이 있는 쪽을 고르세요.");
}

export function notesHTML(an) {
  const l = [];
  for (const n of an.notes) {
    if (n.kind === "goalGap") l.push(`바라는 것(${cardRef(n.a)})과 지금 흐름의 결과(${cardRef(n.b)})의 기운이 엇갈려요. 방향을 조금 틀어야 바라는 곳에 닿을 수 있어요.`);
    if (n.kind === "heartGap") l.push(`나(${cardRef(n.a)})와 상대(${cardRef(n.b)})의 마음 온도가 꽤 달라요. 같은 일을 서로 다르게 느끼고 있을 수 있어요.`);
  }
  return l.join("<br>");
}

// ---------------------------------------------------------------- 역할별 카드 찾기
export const find = (an, ...roles) => { for (const r of roles) { const c = an.open.find((x) => x.role === r); if (c) return c; } return null; };

export function adviceHTML(an) {
  const adv = find(an, "advice", "breakthrough", "helper", "strength", "core", "yearCore");
  const l = [];
  if (adv) l.push(`행동의 힌트는 ${cardRef(adv)}에 있어요. ${Q(adv.a, "과", "와")} ${Q(adv.b)}${hasJong(adv.b) ? "을" : "를"} 오늘 할 수 있는 작은 행동으로 바꿔 보세요.`);
  const best = an.pros[0];
  if (best && best !== adv) l.push(`힘이 되는 카드는 ${refYe(best)}. ${firstOf(best.bright)} 같은 면을 살리세요.`);
  const worst = an.cons[0];
  if (worst) l.push(`피해야 할 건 ${cardRef(worst)}의 ${firstOf(worst.dark)} 같은 모습이에요.`);
  return l.join("<br>") || "뚜렷한 조언 자리가 없어요. 가장 밝은 키워드를 행동으로 옮겨 보세요.";
}

export function mindHTML(an) {
  const other = find(an, "other"), self = find(an, "self"), view = find(an, "viewMe"), between = find(an, "between");
  const l = [];
  if (other) l.push(`상대의 마음은 ${cardRef(other)} — ${firstOf(other.topical.length ? other.topical : [other.a, other.b])} 쪽이에요. (${toneWord(other.tone)})`);
  if (view) l.push(`상대 눈에 나는 ${cardRef(view)} — ${firstOf([view.a, view.b])}처럼 보여요.`);
  if (self) l.push(`내 마음은 ${cardRef(self)} — ${listYe([self.a, self.b])}.`);
  if (between) l.push(`둘 사이의 공기는 ${listYe([between.a, between.b])}.`);
  if (!l.length) {
    const c = find(an, "present", "hidden", "core", "answer") || an.open[0];
    if (c) l.push(`이 배열에는 상대 자리가 따로 없어요. 대신 ${cardRef(c)}의 ${esc(q(c.a))}, ${Q(c.b, "으로", "로")} 지금 마음의 분위기를 짐작해 볼 수 있어요.`);
  }
  return l.join("<br>");
}

export const toneWord = (t) => (t >= 0.35 ? "밝은 기운" : t <= -0.35 ? "어두운 기운" : "밝음과 어두움이 섞임");

export function outcomeHTML(an) {
  const c = find(an, "outcome", "future", "nearFuture", "resultA", "answer", "core", "yearCore", "bright");
  if (!c) return "";
  return `결과 쪽 카드는 ${cardRef(c)}${hasJong(c.rev ? "역" : c.card.ko) ? "이고" : "고"}, ${firstOf(c.topical.length ? c.topical : [c.a, c.b])} 같은 모습이에요. (${toneWord(c.tone)})`;
}

// ---------------------------------------------------------------- 판단 단계 (질문 형태에 맞춰 순서를 바꾼다)
export function judgmentHTML(an) {
  const parts = [];
  const add = (title, html) => { if (html) parts.push(`<div class="nav-sec"><div class="nav-sec-t">${title}</div>${html}</div>`); };
  const t = an.q.type;
  const V = () => add("⚖️ 저울질", verdictHTML(an));
  const S = () => add("🌤 흐름", shapeHTML(an));
  const T = () => add("⏳ 속도", paceHTML(an));
  if (an.choice) add("🔀 두 길 비교", choiceHTML(an));
  if (t === "when") { T(); S(); }
  else if (t === "how") { add("🧭 어떻게 하면 좋을까", adviceHTML(an)); V(); }
  else if (t === "mind") { add("💭 마음", mindHTML(an)); V(); }
  else if (t === "outcome") { S(); add("🏁 결과", outcomeHTML(an)); V(); }
  else { V(); S(); }
  add("📅 열두 달", monthsHTML(an));
  add("🔎 눈여겨볼 점", notesHTML(an));
  return parts.join("");
}

// ================================================================ 1.5 자세한 풀이
const nameOf = (c) => c.rev ? "역" : c.card.ko;
const jong = (c) => hasJong(nameOf(c));

/** 역방향이면 정방향이었을 때의 기운, 정방향이면 뒤집혔을 때 조심할 기운 (둘 다 사용자 키워드) */
export function flipLine(c) {
  if (!c.flip || !c.flip.length) return "";
  const brighter = c.flipTone > c.tone + 0.3, darker = c.flipTone < c.tone - 0.3;
  if (c.rev) {
    if (brighter) return `정방향이었다면 ${firstOf(c.flip)} 쪽이었을 기운이 뒤집혀 나왔어요. 그 기운이 제대로 펼쳐지지 못한 상태로, 다시 바로 세우는 게 숙제예요.`;
    if (darker) return `정방향이었다면 ${firstOf(c.flip)} 쪽의 무거운 기운이었을 텐데, 뒤집혀 나와 오히려 그 무게가 풀린 모습이에요.`;
    return `정방향이었다면 ${firstOf(c.flip)} 쪽이었어요. 뒤집혀서 결이 달라진 만큼, 두 면을 비교해 보면 지금 상황이 더 또렷해져요.`;
  }
  if (darker) return `<span class="nav-dim">이 카드가 뒤집히면 ${firstOf(c.flip)} 쪽이 돼요. 지금은 바로 섰으니 그쪽으로 기울지 않게 지켜 주면 돼요.</span>`;
  if (brighter) return `<span class="nav-dim">이 카드가 뒤집히면 오히려 ${firstOf(c.flip)} 쪽이에요. 지금의 무거움이 풀리면 그쪽으로 넘어갈 수 있다는 힌트예요.</span>`;
  return `<span class="nav-dim">뒤집힌 면은 ${firstOf(c.flip)} 쪽이에요.</span>`;
}

/** 한 카드 안의 밝은 쪽 · 어두운 쪽 */
export function splitLine(c) {
  if (c.bright.length && c.dark.length) return `이 카드 안에는 밝은 쪽(${firstOf(c.bright)})과 어두운 쪽(${firstOf(c.dark)})이 함께 있어요. 내 상황이 어느 쪽에 더 가까운지가 읽기의 열쇠예요.`;
  return "";
}

/** 앞 시간 카드와의 연결 */
export function linkLine(c) {
  const l = c.prev;
  if (!l) return "";
  const from = `앞 자리 ${b(l.from.pos.name)}의 ${Q(l.from.a)}`;
  return {
    better: `${from}에서 기운이 한결 밝아졌어요. 어려움을 지나 나아지는 길목이에요.`,
    worse: `${from}보다 기운이 어두워졌어요. 이 사이에서 무엇이 틀어지는지 살펴보세요.`,
    keepUp: `${from}에서 밝은 기운이 그대로 이어지고 있어요.`,
    keepDown: `${from}의 무거움이 아직 이어지고 있어요. 흐름을 끊어 줄 계기가 필요해요.`,
    shift: `${from}에서 분위기가 바뀌어 이어져요.`,
  }[l.kind];
}

// 질문 주제와 잘 맞닿는 수트 (수트의 큰 성격만 쓴다)
const FIT = { love: ["c"], work: ["w", "p"], money: ["p"], study: ["s"], health: ["w"], people: ["c"] };
const SUIT_KO = { w: "완즈(열정과 행동)", c: "컵(감정과 관계)", s: "소드(생각과 갈등)", p: "펜타클(현실과 돈)" };
export function suitFitLine(c, q) {
  if (!q.topic || c.major || !FIT[q.topic]) return "";
  if (FIT[q.topic].includes(c.card.suit)) return `<span class="nav-dim">${SUIT_KO[c.card.suit]} 카드라 ${esc(q.area)} 질문과 바로 맞닿아 있어요.</span>`;
  return "";
}

export function confidenceLine(an) {
  const v = an.verdict;
  if (v.rule) return "";
  const pct = Math.round(v.agree * 100);
  return `<span class="nav-dim">확신 정도: ${b(v.confidence)} — 무게를 실은 카드의 ${pct}%가 같은 쪽을 가리켜요.</span>`;
}

export function monthsHTML(an) {
  const m = an.months;
  if (!m) return "";
  const nm = (c) => c.pos.name.replace("의 흐름", "");
  const l = [];
  if (m.best.length) l.push(`☀️ 가장 밝은 달: ${m.best.map((c) => `${b(nm(c))}(${esc(c.card.ko)} · ${Q(c.a)})`).join(", ")}`);
  if (m.worst.length) l.push(`🌧️ 조심할 달: ${m.worst.map((c) => `${b(nm(c))}(${esc(c.card.ko)} · ${Q(c.a)})`).join(", ")}`);
  const qs = m.quarters.filter((x) => x.tone != null).map((x) => `${x.n}분기 ${x.tone >= 0.35 ? "☀️" : x.tone <= -0.35 ? "🌧️" : "⛅"}`);
  if (qs.length) l.push(`분기별: ${qs.join(" · ")}`);
  return l.join("<br>");
}

// ---------------------------------------------------------------- 종합 풀이 (읽어 주는 사람의 말투로 이어 쓴 글)
export function narrativeHTML(an, rnd = Math.random) {
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const qs = an.q.raw;
  const P = [];
  const now = find(an, "present", "self", "core", "answer", "surface", "early", "yearCore");
  const root = find(an, "past", "root", "recentPast", "essence", "motive");
  const block = find(an, "obstacle", "cross", "trap", "frame", "warn");
  const hidden = find(an, "hidden", "env", "coldView", "between");
  const end = find(an, "outcome", "future", "nearFuture", "late", "bright", "resultA");
  const adv = find(an, "advice", "breakthrough", "helper", "strength");

  P.push(qs ? `${Q(qs, "이라는", "라는")} 질문에 카드들이 들려주는 이야기를 이어서 읽어 볼게요.` : `이번 카드들이 들려주는 이야기를 이어서 읽어 볼게요.`);
  let p1 = "";
  if (now) p1 += `지금은 ${Q(now.a, "과", "와")} ${Q(now.b)} 같은 기운이 중심에 있어요${now.major ? " (메이저 카드라 무게가 커요)" : ""}. `;
  if (root && root !== now) p1 += `${pick(["그 바탕에는", "이렇게 된 뿌리에는", "거슬러 올라가면"])} ${Q(root.a)}${hasJong(root.a) ? "이" : "가"} 있어요. `;
  if (hidden) p1 += `${pick(["겉으로 잘 드러나지 않지만", "한편 주변에서는"])} ${Q(hidden.a)} 같은 분위기도 함께 작용하고 있어요. `;
  if (p1) P.push(p1.trim());
  let p2 = "";
  if (block && block.tone >= 0.35) p2 += `걸림돌 자리에는 ${Q(block.a, "과", "와")} ${Q(block.b)} 같은 밝은 말이 나왔어요. 좋은 것도 지나치거나 거기에 기대기만 하면 짐이 될 수 있다는 뜻이에요. `;
  else if (block) p2 += `${pick(["다만", "하지만", "걸리는 건"])} ${Q(block.a, "과", "와")} ${Q(block.b)} 같은 면이 발목을 잡을 수 있어요. `;
  if (an.shape) p2 += { rise: "그래도 흐름은 뒤로 갈수록 밝아져요. ", fall: "흐름은 뒤로 갈수록 무거워지니 미리 대비가 필요해요. ", valley: "중간에 한 번 고비가 오지만 다시 올라와요. ", peak: "중간에 가장 좋은 때가 오니 그때를 놓치지 마세요. ", flatUp: "흐름은 처음부터 끝까지 밝게 이어져요. ", flatDown: "어두운 기운이 길게 이어지니 서두르지 말고 버텨야 해요. ", flat: "흐름은 크게 오르내리지 않고 잔잔해요. " }[an.shape];
  if (end && end !== now) p2 += `이대로 가면 ${Q(end.a, "과", "와")} ${Q(end.b)} 같은 모습에 닿게 돼요. `;
  if (p2) P.push(p2.trim());
  let p3 = "";
  const v = an.verdict;
  const ans = v.rule || v.label;
  if (an.q.type === "yesno" || v.rule) p3 += `그래서 타곰이의 답은 ${B(ans, "이에요", "예요")}. `;
  else if (an.q.type === "choice" && an.choice) p3 += an.choice.pick ? `두 길 중에서는 ${B(an.choice.pick, "이", "가")} 더 밝아 보여요. ` : `두 길의 기운은 비슷해요. `;
  else p3 += `전체 기운은 ${B({ "예": "밝은 쪽", "아마 예": "조금 밝은 쪽", "반반": "어느 쪽도 아닌 가운데", "아마 아니오": "조금 어두운 쪽", "아니오": "어두운 쪽" }[v.label], "이에요", "예요")}. `;
  if (adv) p3 += `${pick(["열쇠는", "길잡이는", "해답의 실마리는"])} ${b(adv.pos.name)}의 ${Q(adv.a, "과", "와")} ${Q(adv.b)}${hasJong(adv.b) ? "이에요" : "예요"}. `;
  else if (an.pros[0]) p3 += `${b(an.pros[0].pos.name)}의 ${Q(an.pros[0].bright[0] || an.pros[0].a, "을", "를")} 붙잡고 가세요. `;
  if (end && end.rev && end.flip?.length && end.flipTone > end.tone + 0.3) p3 += `결과 카드가 뒤집혀 나왔으니, 정방향의 ${Q(end.flip[0], "과", "와")} ${Q(end.flip[1] || end.flip[0])} 쪽으로 바로 세우는 게 숙제예요. `;
  const neg = v.score < -0.12 || v.rule === "아니오";
  if (an.pace.label === "slow" || an.pace.label === "bitSlow") p3 += neg ? "지금은 때가 무르익지 않았으니 시간을 두고 다시 보세요." : "서두르기보다 시간을 들일수록 좋아요.";
  else if (an.pace.label === "fast" || an.pace.label === "bitFast") p3 += neg ? "일이 빠르게 움직일 수 있으니 섣불리 결정하지 말고 한 번 더 따져 보세요." : "움직임이 빠른 편이니 기회가 오면 망설이지 마세요.";
  P.push(p3.trim());
  return P.map((x) => `<p class="nav-p">${x}</p>`).join("");
}

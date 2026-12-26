// 타곰이 AI 엔진 — 규칙 기반 전문가 시스템 (인터넷·외부 AI 없이 휴대폰 안에서 동작)
//
//  1) 질문 이해: 주제(연애·일·돈…)와 질문 형태(예/아니오·시기·방법·속마음…)를 사전으로 가려낸다.
//  2) 키워드 분류: 사용자 키워드마다 어조(+/-), 주제 관련도, 속도를 사전으로 매긴다.
//  3) 추론: 자리의 무게 × 카드 어조로 판단 점수, 시간 흐름의 모양, 속도, 도움·걸림 카드를 구한다.
//  4) 근거: 모든 판단에 어떤 카드의 어떤 키워드 때문인지 근거를 남긴다.
// 카드 뜻은 사용자 키워드만 쓴다.

import { POSITIVE, NEGATIVE, NEGATORS, OVERRIDE, TOPICS, QTYPES, FAST, SLOW } from "./lexicon.js";

const has = (w, frag) => (frag[0] === "=" ? w === frag.slice(1) : w.includes(frag));
export const short = (w) => w.replace(/\(.*?\)/g, "").trim() || w;

// ---------------------------------------------------------------- 키워드 분류
const toneCache = new Map();
/** 키워드 어조: 1 밝음, -1 어두움, 0 중립 */
export function toneOf(w) {
  if (toneCache.has(w)) return toneCache.get(w);
  let t;
  if (w in OVERRIDE) t = OVERRIDE[w];
  else {
    let best = null;
    for (const f of POSITIVE) if (has(w, f) && (!best || f.length > best.f.length)) best = { f, s: 1 };
    for (const f of NEGATIVE) if (has(w, f) && (!best || f.length > best.f.length)) best = { f, s: -1 };
    if (!best) t = NEGATORS.test(w) ? -1 : 0;
    else t = best.s > 0 && NEGATORS.test(w) && !NEGATORS.test(best.f) ? -1 : best.s; // 부정 표현은 밝은 말만 뒤집는다 (미련 없는 같은 예외는 OVERRIDE)
  }
  toneCache.set(w, t);
  return t;
}

export function topicHits(w, topic) {
  const T = TOPICS[topic];
  if (!T) return 0;
  let n = 0;
  for (const f of T.kw) if (has(w, f)) n++;
  return n;
}

export function paceOf(w) {
  if (SLOW.some((f) => w.includes(f))) return -1;
  if (FAST.some((f) => w.includes(f))) return 1;
  return 0;
}

// ---------------------------------------------------------------- 질문 이해
export function understand(question) {
  const raw = (question || "").trim();
  const out = { raw, topic: null, topicName: "", area: "", type: null, typeName: "", types: [] };
  if (!raw) return out;
  let best = 0;
  for (const [key, T] of Object.entries(TOPICS)) {
    const m = raw.match(new RegExp(T.q.source, "g"));
    const n = m ? m.length : 0;
    if (n > best) { best = n; out.topic = key; out.topicName = T.name; out.area = T.area; }
  }
  for (const t of QTYPES) if (t.re.test(raw)) out.types.push(t.key);
  // "어떻게 될까"는 결과를 묻는 말이지 예/아니오가 아니다
  if (out.types.includes("outcome") && out.types.includes("yesno") && /어떻게 ?될/.test(raw)) out.types = out.types.filter((x) => x !== "yesno");
  const order = ["choice", "when", "mind", "how", "yesno", "outcome"];
  out.type = order.find((k) => out.types.includes(k)) || null;
  out.typeName = out.type ? QTYPES.find((t) => t.key === out.type).name : "";
  return out;
}

// ---------------------------------------------------------------- 자리 무게
const WEIGHT = {
  answer: 3, outcome: 2.2, core: 2, yearCore: 2, future: 1.8, nearFuture: 1.6, between: 1.2, present: 1.2, late: 1, bright: 1,
  other: 1, mid: 0.9, early: 0.8, goal: 0.8, helper: 0.8, strength: 0.8, self: 0.8, essence: 0.7, env: 0.7, hidden: 0.7, attitude: 0.7,
  advice: 0.6, breakthrough: 0.6, root: 0.6, cross: 0.6, month: 0.6, viewOther: 0.6, viewMe: 0.6, recentPast: 0.5, obstacle: 0.5,
  surface: 0.5, coldView: 0.5, hope: 0.5, motive: 0.5, warn: 0.5, past: 0.4, trap: 0.4, frame: 0.4,
  flowA: 1, resultA: 2, flowB: 1, resultB: 2,
};
export const BLOCK_ROLES = new Set(["obstacle", "cross", "trap", "frame", "warn", "surface", "coldView"]);
export const HELP_ROLES = new Set(["advice", "breakthrough", "helper", "strength", "bright", "goal"]);
const TIME_ROLES = ["past", "recentPast", "present", "early", "mid", "late", "nearFuture", "future", "outcome"];

// ---------------------------------------------------------------- 시드 난수 (같은 리딩은 같은 문장)
export function seeded(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
}

// ---------------------------------------------------------------- 분석
/**
 * @param sp     스프레드
 * @param items  [{id, rev, flipped}]
 * @param CARD   id → 카드
 * @param opts   { question, reversedOn, roles: [역할 키…], topic?: 주제를 바꿔 다시 읽을 때 }
 */
export function analyze(sp, items, CARD, opts = {}) {
  const revOn = opts.reversedOn !== false;
  const q = understand(opts.question);
  if (opts.topic && TOPICS[opts.topic]) Object.assign(q, { topic: opts.topic, topicName: TOPICS[opts.topic].name, area: TOPICS[opts.topic].area });
  const roles = opts.roles || [];
  const used = new Set();
  const cards = items.map((it, k) => {
    if (!it.flipped) return null;
    const card = CARD[it.id];
    const rev = revOn && !!it.rev;
    const list = rev ? card.rev : card.up;
    const kws = list.map((w, idx) => ({
      w, s: short(w), idx,
      tone: toneOf(w), topic: q.topic ? topicHits(w, q.topic) : 0, pace: paceOf(w),
    }));
    const tone = kws.reduce((a, x) => a + x.tone, 0) / Math.max(1, kws.length);
    const role = roles[k] || null;
    const major = card.arcana === "major";
    const weight = (WEIGHT[role] ?? 0.8) * (major ? 1.3 : 1);
    return { k, card, rev, list, kws, tone, role, weight, major, court: card.arcana === "minor" && card.num >= 11, pos: sp.positions[k] };
  });
  const open = cards.filter(Boolean);

  // 카드마다 문장에 엮을 키워드 두 개: 주제에 맞는 말 > 사용자가 앞에 적은 말, 다른 카드와 겹치지 않게
  for (const c of open) {
    const n = c.kws.length;
    // 자리 성격에 맞는 말 우선: 걸림돌 자리는 어두운 말, 조언·강점 자리는 밝은 말
    const want = BLOCK_ROLES.has(c.role) ? -1 : HELP_ROLES.has(c.role) ? 1 : 0;
    const score = (x) => x.topic * 3 + (n - x.idx) / n + (want && x.tone === want ? 1.5 : 0);
    const ranked = c.kws.slice().sort((x, y) => score(y) - score(x));
    const fresh = ranked.filter((x) => !used.has(x.s));
    const pick = (fresh.length >= 2 ? fresh : ranked).slice(0, 2);
    if (pick.length === 1) pick.push(pick[0]);
    pick.forEach((x) => used.add(x.s));
    c.a = pick[0].s; c.b = pick[1].s;
    c.topical = c.kws.filter((x) => x.topic > 0).sort((x, y) => y.topic - x.topic || x.idx - y.idx).map((x) => x.s);
    c.bright = c.kws.filter((x) => x.tone > 0).map((x) => x.s);
    c.dark = c.kws.filter((x) => x.tone < 0).map((x) => x.s);
    c.paceWords = c.kws.filter((x) => x.pace !== 0);
    // 반대 면(역방향이면 정방향 키워드, 정방향이면 역방향 키워드): 주제에 맞는 말 먼저
    const other = (c.rev ? c.card.up : c.card.rev).map((w, idx) => ({ s: short(w), topic: q.topic ? topicHits(w, q.topic) : 0, idx }));
    c.flip = other.sort((x, y) => y.topic - x.topic || x.idx - y.idx).map((x) => x.s);
    const otherList = c.rev ? c.card.up : c.card.rev;
    c.flipTone = otherList.reduce((acc, w) => acc + toneOf(w), 0) / Math.max(1, otherList.length);
  }

  // 판단 점수
  let sw = 0, st = 0;
  const contrib = [];
  for (const c of open) {
    if (c.role === "flowA" || c.role === "flowB" || c.role === "resultA" || c.role === "resultB") continue;
    sw += c.weight; st += c.weight * c.tone;
    contrib.push({ c, v: c.weight * c.tone });
  }
  const score = sw ? st / sw : 0;
  let verdict = {
    score,
    label: score >= 0.35 ? "예" : score >= 0.12 ? "아마 예" : score > -0.12 ? "반반" : score > -0.35 ? "아마 아니오" : "아니오",
    rule: null,
  };
  if (sp.key === "yesno" && cards[0] && revOn) verdict.rule = cards[0].rev ? "아니오" : "예";
  contrib.sort((x, y) => y.v - x.v);
  const pros = contrib.filter((x) => x.v > 0.05).slice(0, 2).map((x) => x.c);
  const cons = contrib.filter((x) => x.v < -0.05).reverse().slice(0, 2).map((x) => x.c);

  // 양자택일
  let choice = null;
  if (sp.key === "seesaw") {
    const side = (f, r) => {
      const xs = [cards[f], cards[r]].filter(Boolean);
      if (!xs.length) return null;
      const w = xs.reduce((a, c) => a + (c.role.startsWith("result") ? 2 : 1), 0);
      return xs.reduce((a, c) => a + (c.role.startsWith("result") ? 2 : 1) * c.tone, 0) / w;
    };
    const A = side(1, 2), B = side(3, 4);
    if (A != null && B != null) choice = { A, B, pick: Math.abs(A - B) < 0.15 ? null : A > B ? "A" : "B" };
  }

  // 시간 흐름의 모양
  let seq = open.filter((c) => TIME_ROLES.includes(c.role)).sort((x, y) => TIME_ROLES.indexOf(x.role) - TIME_ROLES.indexOf(y.role) || x.k - y.k);
  if (sp.key === "yearly") seq = open.filter((c) => c.role === "month");
  let shape = null;
  if (seq.length >= 2) {
    const t = seq.map((c) => c.tone);
    const first = t[0], last = t[t.length - 1];
    const mid = t.slice(1, -1);
    const lo = mid.length ? Math.min(...mid) : null, hi = mid.length ? Math.max(...mid) : null;
    if (lo != null && lo < first - 0.25 && lo < last - 0.25) shape = "valley";
    else if (hi != null && hi > first + 0.25 && hi > last + 0.25) shape = "peak";
    else if (last - first > 0.25) shape = "rise";
    else if (first - last > 0.25) shape = "fall";
    else shape = (first + last) / 2 >= 0.15 ? "flatUp" : (first + last) / 2 <= -0.15 ? "flatDown" : "flat";
  }

  // 속도
  const paceSum = open.reduce((a, c) => a + c.paceWords.reduce((b, x) => b + x.pace, 0), 0);
  const pace = { sum: paceSum, label: paceSum >= 2 ? "fast" : paceSum <= -2 ? "slow" : paceSum > 0 ? "bitFast" : paceSum < 0 ? "bitSlow" : "normal",
    words: open.flatMap((c) => c.paceWords.map((x) => ({ c, w: x.s, pace: x.pace }))) };

  // 엇갈림
  const by = (r) => open.find((c) => c.role === r);
  const notes = [];
  const goal = by("goal"), out = by("outcome");
  if (goal && out && Math.sign(goal.tone) !== Math.sign(out.tone) && Math.abs(goal.tone - out.tone) > 0.5) notes.push({ kind: "goalGap", a: goal, b: out });
  const me = by("self"), you = by("other");
  if (me && you && Math.abs(me.tone - you.tone) > 0.7) notes.push({ kind: "heartGap", a: me, b: you });

  // 판단의 확신: 무게 있는 카드 중 같은 쪽을 가리키는 비율
  const sign = Math.sign(score);
  const agreeW = contrib.filter((x) => Math.sign(x.c.tone) === sign && Math.abs(x.c.tone) >= 0.2).reduce((a, x) => a + x.c.weight, 0);
  verdict.agree = sw ? agreeW / sw : 0;
  verdict.confidence = Math.abs(score) < 0.12 ? "낮음" : verdict.agree >= 0.6 && Math.abs(score) >= 0.3 ? "높음" : "보통";

  // 시간 순서로 붙은 카드끼리의 관계
  const links = [];
  for (let i = 1; i < seq.length; i++) {
    const x = seq[i - 1], y = seq[i];
    const d = y.tone - x.tone;
    links.push({ from: x, to: y, kind: d > 0.4 ? "better" : d < -0.4 ? "worse" : y.tone >= 0.2 && x.tone >= 0.2 ? "keepUp" : y.tone <= -0.2 && x.tone <= -0.2 ? "keepDown" : "shift" });
  }
  for (const l of links) l.to.prev = l;

  // 1년운: 좋은 달·조심할 달·분기
  let months = null;
  if (sp.key === "yearly") {
    const ms = open.filter((c) => c.role === "month");
    if (ms.length) {
      const sorted = ms.slice().sort((x, y) => y.tone - x.tone);
      const quarters = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11]].map((idx, n) => {
        const cs = idx.map((k) => cards[k]).filter(Boolean);
        return { n: n + 1, cards: cs, tone: cs.length ? cs.reduce((a, c) => a + c.tone, 0) / cs.length : null };
      });
      months = { best: sorted.filter((c) => c.tone > 0.1).slice(0, 2), worst: sorted.reverse().filter((c) => c.tone < -0.1).slice(0, 2), quarters };
    }
  }

  return { sp, q, revOn, roles, cards, open, verdict, links, months, choice, seq, shape, pace, pros, cons, notes, seed: items.map((i) => i.id + (i.rev ? "r" : "")).join() + q.raw };
}

export const toneLabel = (t) => (t >= 0.35 ? "밝음" : t <= -0.35 ? "어두움" : "섞임");

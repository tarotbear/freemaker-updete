// 타곰이 해석 안내: 모든 스프레드 · 무작위 카드로 안내를 만들어 깨진 문장이 없는지 본다.
import assert from "node:assert/strict";
import { buildGuide, guideText, josa } from "../web/js/navigator.js";
import { SPREADS } from "../web/js/spreads.js";
import { CARDS } from "../web/js/cards-data.js";
import { reply } from "../web/js/ai/chat.js";
import { understand, toneOf } from "../web/js/ai/engine.js";

const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c]));
let seed = 12345;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

assert.equal(josa("바보", "이", "가"), "바보가");
assert.equal(josa("심판", "과", "와"), "심판과");
assert.equal(josa("컵 3", "이", "가"), "컵 3이");
assert.equal(josa("완즈 2", "을", "를"), "완즈 2를");

const allKw = new Set(CARDS.flatMap((c) => [...c.up, ...c.rev, ...(c.revNeg || [])].map((w) => w.replace(/\(.*?\)/g, "").trim())));
// 질문 이해
const U = (s) => { const u = understand(s); return `${u.topic}/${u.type}`; };
assert.equal(U("이직해도 될까?"), "work/yesno");
assert.equal(U("그 사람이 나를 어떻게 생각할까"), "love/mind");
assert.equal(U("주식 투자 어떻게 해야 해"), "money/how");
assert.equal(U("시험 합격할 수 있을까"), "study/yesno");
assert.equal(U("올해 내 일은 어떻게 될까"), "work/outcome");
assert.equal(U("언제쯤 연락이 올까요"), "null/when");
// 키워드 어조
assert.equal(toneOf("좋지않음"), -1);
assert.equal(toneOf("자신감없는"), -1);
assert.equal(toneOf("미련 없는"), 1);
assert.equal(toneOf("기회를 놓침"), -1);
assert.equal(toneOf("행복가득"), 1);

const ASKS = ["안녕", "언제쯤?", "어떻게 해야 해?", "결과는?", "왜 그렇게 봤어?", "조심할 점은?", "좋은 점은?", "상대 마음은?", "2번 카드는?", "해 카드는?",
  "연애 쪽으로 보면?", "돈 쪽으로 보면?", "요즘 너무 불안해", "될까?", "고마워", "아무말", "전체 흐름 정리해 줘", "A랑 B 중 어느 쪽?", "총평", "더 자세히", "정방향이었다면?", "제일 좋은 카드는?", "최악은?", "확률 몇 프로야?"];
// 카드 순서를 말로 묻기 · 받침에 맞는 조사
{
  const sp = SPREADS.find((x) => x.key === "three-time");
  const items = [0, 1, 6].map((i, k) => ({ id: CARDS[i].id, rev: k === 1, flipped: true }));
  const ctx = { CARD, items, sp, opts: { reversedOn: true, question: "" } };
  const an = buildGuide(sp, items, CARD, { reversedOn: true, question: "" }).analysis;
  const focus = (t) => reply(an, t, ctx).focus;
  assert.equal(focus("첫 번째 카드 알려줘"), 0);
  assert.equal(focus("둘째 카드는?"), 1);
  assert.equal(focus("세 번째 카드는?"), 2);
  assert.equal(focus("세 번째는?"), 2);
  assert.equal(focus("마지막 카드는?"), 2);
  assert.match(reply(an, "0번 카드는?", ctx).html, /1번부터 3번까지/);
  assert.match(reply(an, "열두 번째 카드는?", ctx).html, /12번 카드는 없어요/);
  assert.doesNotMatch(reply(an, "두 번째 만남은 언제쯤?", ctx).html, /nav-kws/); // 카드가 아니라 시기를 묻는 말
  const mind = reply(an, "상대 마음은?", ctx).html;
  assert.match(mind, /‘교만함’으로 지금/);
}

let n = 0, chats = 0;
for (const sp of SPREADS) {
  for (let t = 0; t < 40; t++) {
    const ids = [...CARDS].sort(() => rnd() - 0.5).slice(0, sp.positions.length);
    const items = ids.map((c) => ({ id: c.id, rev: rnd() < 0.45, flipped: rnd() < 0.85 }));
    const steps = buildGuide(sp, items, CARD, { reversedOn: t % 3 !== 0, question: t % 2 ? "이직해도 될까?" : "" });
    const text = guideText(steps);
    assert.ok(steps.length >= 1);
    assert.ok(!/undefined|NaN|null|\[object/.test(text), `${sp.key}: 깨진 값\n${text}`);
    assert.ok(!/\$\{|<[a-z]/.test(text), `${sp.key}: 남은 태그`);
    // 안내에 나오는 따옴표 키워드는 모두 사용자 DB의 말이어야 한다 (질문·고정 문구 제외)
    for (const m of text.matchAll(/‘([^’]+)’/g)) {
      const w = m[1];
      if (w === "이직해도 될까?" || w === "현재 방향의 끝") continue;
      assert.ok(allKw.has(w), `${sp.key}: DB에 없는 말 ‘${w}’`);
    }
    n++;
    // 대화
    for (const ask of ASKS) {
      const r = reply(steps.analysis, ask, { CARD, items, sp, opts: { reversedOn: t % 3 !== 0, question: "" }, focus: t % 2 ? 0 : null });
      const tx = r.html.replace(/<[^>]+>/g, " ");
      assert.ok(tx.trim().length > 0, `${sp.key} ${ask}: 빈 답`);
      assert.ok(!/undefined|NaN|null|\[object|\$\{/.test(tx), `${sp.key} ${ask}: 깨진 값\n${tx}`);
      for (const m of tx.matchAll(/‘([^’]+)’/g)) {
        const w = m[1];
        if (w === "이직해도 될까?" || ask.includes(w.replace(/…$/, "")) || /^(언제쯤\?|어떻게 해야 해\?|결과는\?|왜 그렇게 봤어\?|조심할 점은\?|상대 마음은\?|2번 카드는\?|연애 쪽으로 보면\?|불안)$/.test(w) || "요즘 너무 불안해".includes(w)) continue;
        assert.ok(allKw.has(w), `${sp.key} 대화 ${ask}: DB에 없는 말 ‘${w}’\n${tx}`);
      }
      chats++;
    }
  }
}
console.log(`통과 해석 안내 ${n}건 · 대화 ${chats}건: 깨진 값 없음, 따옴표 속 말은 모두 사용자 키워드`);

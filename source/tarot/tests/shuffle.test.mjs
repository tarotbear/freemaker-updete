// node tests/shuffle.test.mjs
import { CARDS } from "../web/js/cards-data.js";
import { PhysRandom, factoryDeck, isValidDeck, overhand, riffle, cutThree, restack, simulateWash, mixMetric } from "../web/js/shuffle-engine.js";

const rng = new PhysRandom();
let fail = 0;
const ok = (cond, msg) => { console.log((cond ? "통과 " : "실패 ") + msg); if (!cond) fail++; };
const pos = (deck) => Object.fromEntries(deck.map((d, i) => [d.id, i]));
function spearman(a, b) { // 두 덱의 순서 상관
  const pa = pos(a), pb = pos(b), n = a.length; let s = 0;
  for (const id in pa) s += (pa[id] - pb[id]) ** 2;
  return 1 - (6 * s) / (n * (n * n - 1));
}

const f = factoryDeck(CARDS);
ok(isValidDeck(f, CARDS), "새 덱이 78장 유효");

let d = f;
for (let i = 0; i < 50; i++) d = overhand(d, rng).deck;
ok(isValidDeck(d, CARDS) && d.every((x) => !x.rev), "오버핸드 50회: 순열 유지, 방향 불변");
d = riffle(f, rng).deck; ok(isValidDeck(d, CARDS), "리플: 순열 유지");
const piles = cutThree(f, rng);
ok(piles.reduce((s, p) => s + p.length, 0) === 78 && piles.every((p) => p.length >= 6), `3단 컷: ${piles.map((p) => p.length)}`);
ok(isValidDeck(restack(piles, [2, 0, 1]), CARDS), "다시 쌓기: 순열 유지");

// 리플 7회 후 맨 위 카드 분포 (카이제곱, 자유도 77, 0.1% 임계 ~ 121)
{
  const N = 7800, cnt = {};
  for (let t = 0; t < N; t++) { let x = f; for (let i = 0; i < 7; i++) x = riffle(x, rng).deck; cnt[x[0].id] = (cnt[x[0].id] || 0) + 1; }
  const e = N / 78; let chi = 0; for (const c of CARDS) chi += ((cnt[c.id] || 0) - e) ** 2 / e;
  ok(chi < 121, `리플 7회 맨 위 카드 균등성 카이제곱 ${chi.toFixed(1)}`);
}

// 워시 단독은 현실처럼 불완전하다: 역방향 비율과 계산 속도만 본다
{
  const runs = 20; let revSum = 0, t0 = Date.now();
  for (let r = 0; r < runs; r++) {
    const { deck } = simulateWash(f, rng, 8);
    if (!isValidDeck(deck, CARDS)) { ok(false, "워시 결과가 유효한 덱이 아님"); break; }
    revSum += deck.filter((x) => x.rev).length;
  }
  const revRate = revSum / runs / 78;
  ok(revRate > 0.35 && revRate < 0.65, `워시 8초 역방향 비율 ${(revRate * 100).toFixed(1)}%`);
  console.log(`  워시 8초 1회 계산 ${((Date.now() - t0) / runs).toFixed(0)}ms`);
}
// 자동 진행 순서(워시 8초 → 리플 3 → 오버핸드 3 → 3단 컷)는 충분히 섞여야 한다
{
  const runs = 40; let rhoSum = 0, scoreSum = 0;
  for (let r = 0; r < runs; r++) {
    let d = simulateWash(f, rng, 8).deck;
    for (let i = 0; i < 3; i++) d = riffle(d, rng).deck;
    for (let i = 0; i < 3; i++) d = overhand(d, rng).deck;
    d = restack(cutThree(d, rng), [1, 2, 0]);
    rhoSum += Math.abs(spearman(f, d)); scoreSum += mixMetric(f, d).score;
  }
  ok(rhoSum / runs < 0.15, `자동 진행 후 |rho| 평균 ${(rhoSum / runs).toFixed(3)} (무작위 기대값 약 0.09)`);
  ok(scoreSum / runs > 0.8, `자동 진행 후 섞임 점수 평균 ${(scoreSum / runs * 100).toFixed(0)}%`);
}
// 완전 무작위 순열의 섞임 점수 기준선
{
  let sc = 0; for (let r = 0; r < 200; r++) { const d = f.slice(); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } sc += mixMetric(f, d).score; }
  console.log(`  참고: 완전 무작위 순열의 섞임 점수 평균 ${(sc / 200 * 100).toFixed(0)}%`);
}
// 섞지 않고 바로 모으면 순서·방향이 그대로여야 한다 (숨은 난수 없음)
{
  const { deck } = simulateWash(f, rng, 0);
  ok(spearman(f, deck) > 0.99 && deck.every((x) => !x.rev), `워시 0초: 순서 상관 ${spearman(f, deck).toFixed(3)}, 역방향 ${deck.filter((x) => x.rev).length}장`);
}
// 짧은 워시는 덜 섞인다 (현실과 같음)
{
  let rev = 0, rho = 0; const runs = 20;
  for (let r = 0; r < runs; r++) { const { deck } = simulateWash(f, rng, 0.5); rev += deck.filter((x) => x.rev).length; rho += Math.abs(spearman(f, deck)); }
  console.log(`  참고: 0.5초 워시 역방향 ${(rev / runs / 78 * 100).toFixed(1)}%, 순서 상관 ${(rho / runs).toFixed(3)}`);
}
console.log(fail ? `실패 ${fail}건` : "모두 통과");
process.exit(fail ? 1 : 0);

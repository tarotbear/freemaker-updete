// 현실 셔플 엔진
// -----------------------------------------------------------------------------
// 원칙
// 1) 카드 순서와 정·역방향은 "손동작의 결과"로만 바뀐다. 결과 카드를 따로 뽑는 난수는 없다.
// 2) 난수는 손동작의 물리 조건(패킷 크기, 컷 위치, 손의 흔들림 등)에만 쓴다. (crypto 난수)
// 3) 덱은 리딩이 끝나도 그대로 남는다. 실제 덱처럼 지난 상태에서 다음 셔플이 시작된다.
// 4) 역방향은 테이블 워시에서 카드가 반 바퀴 이상 돌았을 때만 생긴다.
//    (오버핸드·리플·컷은 카드를 돌리지 않으므로 방향을 바꾸지 않는다)
// 덱 배열의 0번이 맨 위 카드다.

export class PhysRandom {
  constructor() {
    this.pool = new Uint32Array(1024);
    this.i = this.pool.length;
  }
  next() { // [0,1)
    if (this.i >= this.pool.length) {
      globalThis.crypto.getRandomValues(this.pool);
      this.i = 0;
    }
    return this.pool[this.i++] / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  normal(mean = 0, sd = 1) {
    let u = 0;
    while (u === 0) u = this.next();
    const v = this.next();
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  binomial(n, p) {
    let k = 0;
    for (let j = 0; j < n; j++) if (this.next() < p) k++;
    return k;
  }
}

export function factoryDeck(cards) {
  // 새 덱: 메이저 0~21, 완즈, 컵, 소드, 펜타클 순, 모두 정방향
  return cards.map((c) => ({ id: c.id, rev: false }));
}

export function isValidDeck(deck, cards) {
  if (!Array.isArray(deck) || deck.length !== cards.length) return false;
  const ids = new Set(cards.map((c) => c.id));
  const seen = new Set();
  for (const d of deck) {
    if (!d || !ids.has(d.id) || seen.has(d.id) || typeof d.rev !== "boolean") return false;
    seen.add(d.id);
  }
  return true;
}

// ---------------------------------------------------------------------------
// 오버핸드(힌두) 셔플: 오른손 덱 위에서 작은 패킷을 엄지로 끌어 왼손에 떨어뜨린다.
// 먼저 떨어진 패킷이 아래에 깔리므로 패킷 순서는 뒤집히고, 패킷 안의 순서는 유지된다.
export function overhand(deck, rng) {
  const packets = [];
  let i = 0;
  while (i < deck.length) {
    let size = Math.round(rng.normal(6, 2.6));
    size = Math.max(1, Math.min(14, size));
    size = Math.min(size, deck.length - i);
    packets.push(deck.slice(i, i + size));
    i += size;
  }
  const result = [];
  for (let p = packets.length - 1; p >= 0; p--) result.push(...packets[p]);
  return { deck: result, packets: packets.map((p) => p.length) };
}

// 리플 셔플 (길버트-섀넌-리즈 모형): 반으로 나눈 뒤 남은 장수에 비례해 한 장씩 떨어진다.
export function riffle(deck, rng) {
  const n = deck.length;
  const cut = Math.max(1, Math.min(n - 1, rng.binomial(n, 0.5)));
  const left = deck.slice(0, cut);
  const right = deck.slice(cut);
  // 아래(배열 끝)부터 떨어뜨린다
  let a = left.length, b = right.length;
  const fromBottom = [];
  const drops = []; // 'L' | 'R' (아래부터)
  while (a > 0 || b > 0) {
    if (rng.next() < a / (a + b)) { fromBottom.push(left[--a]); drops.push("L"); }
    else { fromBottom.push(right[--b]); drops.push("R"); }
  }
  return { deck: fromBottom.reverse(), cut, drops };
}

// 3단 컷: 덱을 위에서부터 세 더미로 나눈다. 손으로 나누는 것이라 정확히 1/3이 아니다.
export function cutThree(deck, rng) {
  const n = deck.length;
  let c1 = Math.round(rng.normal(n / 3, n / 18));
  c1 = Math.max(6, Math.min(n - 12, c1));
  let c2 = c1 + Math.round(rng.normal(n / 3, n / 18));
  c2 = Math.max(c1 + 6, Math.min(n - 6, c2));
  return [deck.slice(0, c1), deck.slice(c1, c2), deck.slice(c2)];
}

// order: 더미 번호를 고른 순서. 처음 고른 더미가 맨 위가 된다.
export function restack(piles, order) {
  if (order.length !== piles.length || new Set(order).size !== piles.length) {
    throw new Error("더미 순서가 올바르지 않습니다");
  }
  return order.flatMap((k) => piles[k]);
}

// ---------------------------------------------------------------------------
// 테이블 워시: 카드를 테이블에 펼쳐 손바닥으로 문질러 섞는다 (2D 강체 근사).
// 좌표 단위: 테이블 폭 W=1000, 높이 H=600. 카드 70x116.
export const TABLE = { W: 1000, H: 600, CW: 70, CH: 116 };

export class WashTable {
  constructor(deck, rng) {
    this.rng = rng;
    this.time = 0;
    this.phase = "wash"; // wash -> gather -> done
    const cx = TABLE.W / 2, cy = TABLE.H / 2;
    // 덱을 테이블 가운데에 엎어 놓은 상태에서 시작한다 (흩뜨리는 것도 손이 한다)
    this.bodies = deck.map((d, i) => {
      return {
        id: d.id, rev0: d.rev,
        x: cx + rng.normal(0, 1.2), y: cy - (deck.length - i) * 0.35 + rng.normal(0, 1.2),
        th: rng.normal(0, 0.02), vx: 0, vy: 0, w: 0,
        z: deck.length - i, // 위 카드가 z 큼
        travel: 0, turn: 0, captured: false,
      };
    });
    this.autoT = rng.range(0, 10);
    this.autoDir = [1, -1];
    this.autoPhase = [rng.range(0, 6.28), rng.range(0, 6.28)];
    this.autoHands = [this._autoHand(0, 0), this._autoHand(1, 0)];
    this.collected = [];
    this.zTop = deck.length + 1;
  }

  _autoHand(k, t) {
    const cx = TABLE.W / 2, cy = TABLE.H / 2;
    const ph = this.autoPhase[k] + this.autoDir[k] * t * 3.4;
    // 손이 그리는 원의 크기와 중심이 계속 바뀌어 가운데 카드 더미도 빠짐없이 쓸고 지나간다
    const rx = 150 + 110 * Math.abs(Math.sin(t * 0.83 + k * 2.1));
    const ry = 90 + 80 * Math.abs(Math.cos(t * 1.07 + k));
    const ox = (k === 0 ? -1 : 1) * 110 * Math.cos(t * 0.61 + k);
    const oy = 40 * Math.sin(t * 0.47 + k * 1.7);
    return { x: cx + ox + Math.cos(ph) * rx, y: cy + oy + Math.sin(ph) * ry, r: 95 };
  }

  // hands: [{x, y, r}] 사용자의 손가락(테이블 좌표). 비어 있으면 자동 손 두 개가 섞는다.
  step(dt, userHands = []) {
    if (this.phase !== "wash") return;
    const sub = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / sub;
    for (let s = 0; s < sub; s++) this._substep(h, userHands);
  }

  _handsFor(h, userHands) {
    const out = [];
    if (userHands.length) {
      // 화면에서 넘겨준 손가락 위치·속도(테이블 단위/초)를 그대로 쓴다
      for (const u of userHands) out.push({ x: u.x, y: u.y, vx: u.vx || 0, vy: u.vy || 0, r: u.r || 85 });
      return out;
    }
    this.autoT += h;
    // 손 회전 방향이 가끔 바뀐다 (사람 손처럼)
    if (this.rng.next() < h * 0.35) this.autoDir[0] *= -1;
    if (this.rng.next() < h * 0.35) this.autoDir[1] *= -1;
    for (let k = 0; k < 2; k++) {
      const prev = this.autoHands[k];
      const cur = this._autoHand(k, this.autoT);
      cur.x += this.rng.normal(0, 2); cur.y += this.rng.normal(0, 2);
      cur.vx = (cur.x - prev.x) / h; cur.vy = (cur.y - prev.y) / h;
      this.autoHands[k] = cur;
      out.push(cur);
    }
    return out;
  }

  _substep(h, userHands) {
    this.time += h;
    const hands = this._handsFor(h, userHands);
    const B = this.bodies;
    const reach = TABLE.CH * 0.45;
    for (const b of B) {
      for (const hd of hands) {
        const dx = b.x - hd.x, dy = b.y - hd.y;
        const d = Math.hypot(dx, dy);
        const R = hd.r + reach;
        if (d >= R) continue;
        // 손바닥 중심일수록, 그리고 주변보다 위층에 있는 카드일수록 손에 잘 붙는다.
        // 아래층 카드는 덜 끌려가서 층 사이가 어긋나며 섞인다.
        const k = (1 - d / R) * (0.25 + 0.75 * (b.top ?? 1));
        const rvx = hd.vx - b.vx, rvy = hd.vy - b.vy;
        const grip = Math.min(1, 9 * k * h * 2.2);
        b.vx += rvx * grip;
        b.vy += rvy * grip;
        // 손이 카드 중심을 비껴 밀면 회전력이 생긴다 (r × v)
        const torque = (dx * rvy - dy * rvx) / (d * d + 900);
        b.w += torque * k * 7 * h * 60 * 0.05;
        // 손가락 끝으로 눌린 카드는 살짝 밀려난다
        const push = k * k * 260 * h;
        if (d > 1e-3) { b.vx += (dx / d) * push; b.vy += (dy / d) * push; }
        // 손에 밀려 움직이는 카드는 가만히 있는 카드 위로 올라탄다 (층 순서가 계속 바뀜)
        if (this.rng.next() < k * h * 5) b.z = ++this.zTop + this.rng.next();
      }
    }
    // 겹친 카드끼리 마찰: 이웃 평균 속도로 조금씩 끌려간다 (격자 탐색)
    const cell = 90, grid = new Map();
    for (const b of B) {
      const key = ((b.x / cell) | 0) * 1000 + ((b.y / cell) | 0);
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(b);
    }
    for (const b of B) {
      const gx = (b.x / cell) | 0, gy = (b.y / cell) | 0;
      let sx = 0, sy = 0, n = 0, px = 0, py = 0, below = 0;
      for (let ix = -1; ix <= 1; ix++) for (let iy = -1; iy <= 1; iy++) {
        const list = grid.get((gx + ix) * 1000 + (gy + iy));
        if (!list) continue;
        for (const o of list) {
          if (o === b) continue;
          const dx = b.x - o.x, dy = b.y - o.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > 6400) continue;
          sx += o.vx; sy += o.vy; n++;
          if (o.z < b.z) below++;
          const d = Math.sqrt(d2) + 1;
          px += dx / d * (80 - d); py += dy / d * (80 - d);
        }
      }
      b.top = n ? below / n : 1;
      if (n) {
        b.vx += (sx / n - b.vx) * Math.min(1, 0.9 * h);
        b.vy += (sy / n - b.vy) * Math.min(1, 0.9 * h);
        // 가만히 쌓인 카드는 서로 밀어내지 않는다. 움직이는 카드만 옆 카드 위로 미끄러진다
        const moving = Math.min(1, Math.hypot(b.vx, b.vy) / 220);
        b.vx += px * 0.9 * h * moving; b.vy += py * 0.9 * h * moving;
      }
    }
    // 벨벳 천 마찰, 적분, 테이블 가장자리
    const lin = Math.exp(-3.2 * h), ang = Math.exp(-3.8 * h);
    for (const b of B) {
      b.vx *= lin; b.vy *= lin; b.w *= ang;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 1000) { b.vx *= 1000 / sp; b.vy *= 1000 / sp; }
      b.w = Math.max(-14, Math.min(14, b.w));
      b.x += b.vx * h; b.y += b.vy * h; b.th += b.w * h;
      b.travel += sp * h; b.turn += Math.abs(b.w * h);
      // 읽는 사람의 손이 테이블 가장자리로 흩어진 카드를 다시 안쪽으로 모아 준다 (부드러운 타원 경계)
      const ex = (b.x - TABLE.W / 2) / 390, ey = (b.y - TABLE.H / 2) / 215;
      const e2 = ex * ex + ey * ey;
      if (e2 > 1) {
        const f = (Math.sqrt(e2) - 1) * 900 * h;
        b.vx -= ex / Math.sqrt(e2) * f * 2.2; b.vy -= ey / Math.sqrt(e2) * f * 1.2;
      }
      const m = 60;
      if (b.x < m) { b.x = m; b.vx = Math.abs(b.vx) * 0.35; }
      if (b.x > TABLE.W - m) { b.x = TABLE.W - m; b.vx = -Math.abs(b.vx) * 0.35; }
      if (b.y < m) { b.y = m; b.vy = Math.abs(b.vy) * 0.35; }
      if (b.y > TABLE.H - m) { b.y = TABLE.H - m; b.vy = -Math.abs(b.vy) * 0.35; }
    }
  }

  // 지금 모은다면 원래 순서가 얼마나 남을지 추정한다 (0=그대로, 1=충분히 섞임).
  // 모으기 순서는 위치로 정해지므로, 원래 순서와 x·y·중심거리의 순위상관이 클수록 덜 섞인 것이다.
  mixLevel() {
    const B = this.bodies, n = B.length;
    const corr = (vals) => {
      const order = vals.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
      let s = 0;
      order.forEach(([, i], rank) => { s += (rank - i) ** 2; });
      return Math.abs(1 - (6 * s) / (n * (n * n - 1)));
    };
    const cx = TABLE.W / 2, cy = TABLE.H / 2;
    const worst = Math.max(
      corr(B.map((b) => b.x)), corr(B.map((b) => b.y)),
      corr(B.map((b) => Math.hypot(b.x - cx, b.y - cy))));
    let turned = 0;
    for (const b of B) turned += Math.min(1, b.turn / Math.PI);
    return Math.max(0, Math.min(1, (1 - worst) * 0.75 + (turned / n) * 0.25));
  }

  // 모으기: 두 손으로 카드를 가운데로 쓸어 모은다. 먼저 도착한 카드가 맨 아래에 깔린다.
  beginGather() {
    if (this.phase !== "wash") return;
    this.phase = "gather";
    this.gatherTime = 0;
  }

  gatherStep(dt) {
    if (this.phase !== "gather") return this.phase === "done";
    const sub = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / sub;
    const cx = TABLE.W / 2, cy = TABLE.H / 2;
    for (let s = 0; s < sub; s++) {
      this.gatherTime += h;
      const r = 26 + this.gatherTime * 30;
      const arrived = [];
      for (const b of this.bodies) {
        if (b.captured) continue;
        const dx = cx - b.x, dy = cy - b.y;
        const d = Math.hypot(dx, dy);
        const pull = 5.5 + this.gatherTime * 4;
        b.vx = b.vx * Math.exp(-4 * h) + dx * pull * h;
        b.vy = b.vy * Math.exp(-4 * h) + dy * pull * h;
        b.w *= Math.exp(-5 * h);
        b.x += b.vx * h; b.y += b.vy * h; b.th += b.w * h;
        if (d < r) arrived.push(b);
      }
      // 같은 순간 도착: 위에 있던 카드(z 큰 쪽)가 나중에 얹힌다
      arrived.sort((p, q) => p.z - q.z);
      for (const b of arrived) {
        b.captured = true;
        b.stackIndex = this.collected.length;
        // 덱으로 정리할 때 카드 긴 축이 반 바퀴 넘게 돌았으면 위아래가 바뀐다
        const flipped = Math.cos(b.th) < 0;
        b.rev = b.rev0 !== flipped;
        b.squareTh = flipped ? Math.PI : 0;
        this.collected.push(b);
      }
    }
    if (this.collected.length === this.bodies.length || this.gatherTime > 8) {
      for (const b of this.bodies) if (!b.captured) { // 안전장치: 남은 카드는 가까운 순으로
        b.captured = true;
        const flipped = Math.cos(b.th) < 0;
        b.rev = b.rev0 !== flipped;
        b.squareTh = flipped ? Math.PI : 0;
        this.collected.push(b);
      }
      this.phase = "done";
    }
    return this.phase === "done";
  }

  resultDeck() {
    if (this.phase !== "done") throw new Error("아직 모으기가 끝나지 않았습니다");
    // collected[0] 이 맨 아래 → 배열은 맨 위부터
    return this.collected.slice().reverse().map((b) => ({ id: b.id, rev: b.rev }));
  }
}

// 전체 시뮬레이션을 화면 없이 돌린다 (테스트·자동 진행용)
export function simulateWash(deck, rng, seconds = 6, fps = 60) { // seconds=0 이면 섞지 않고 바로 모은다
  const t = new WashTable(deck, rng);
  for (let i = 0; i < seconds * fps; i++) t.step(1 / fps);
  t.beginGather();
  let guard = 0;
  while (!t.gatherStep(1 / fps) && guard++ < 2000);
  return { deck: t.resultDeck(), mix: t.mixLevel() };
}

// 두 덱 사이에 원래 순서가 얼마나 남았는지 (0=그대로, 1=무작위 수준)
// 순위상관의 크기와 "원래 붙어 있던 카드가 여전히 붙어 있는 비율"을 함께 본다.
export function mixMetric(before, after) {
  const n = before.length;
  const pos = new Map(after.map((d, i) => [d.id, i]));
  const p = before.map((d) => pos.get(d.id));
  // 컷(덱을 돌려 붙이기)은 순서를 섞지 않으므로, 모든 컷 위치 가운데 가장 큰 순위상관을 본다
  let rho = 0;
  for (let shift = 0; shift < n; shift++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += (((p[i] + shift) % n) - i) ** 2;
    rho = Math.max(rho, Math.abs(1 - (6 * s) / (n * (n * n - 1))));
  }
  let kept = 0;
  for (let i = 0; i + 1 < n; i++) if (Math.abs(p[i] - p[i + 1]) === 1) kept++;
  const keptRate = kept / (n - 1); // 무작위면 약 2/n
  const randomKept = 2 / n;
  const adjScore = Math.max(0, 1 - (keptRate - randomKept) / (1 - randomKept));
  const base = 0.24; // 완전 무작위 순열에서 나오는 값 정도
  const rhoScore = Math.max(0, 1 - Math.max(0, rho - base) / (1 - base));
  return { rho, keptRate, score: Math.min(rhoScore, adjScore) };
}

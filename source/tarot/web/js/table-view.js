// 벨벳 테이블 캔버스: 워시·모으기·오버핸드·리플·3단 컷을 실제 덱 순서 그대로 그린다.
import { TABLE } from "./shuffle-engine.js";

const ease = (t) => 1 - Math.pow(1 - t, 3);
const CX = TABLE.W / 2, CY = TABLE.H / 2;
const STACK_DY = 0.42, STACK_DX = 0.06;

export class TableView {
  constructor(canvas, backImg) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.back = backImg;
    this.sprites = new Map(); // id -> sprite
    this.mode = "idle"; // idle | wash | gather | sprites
    this.table = null;
    this.pointers = new Map();
    this.labels = []; // [{x,y,text}]
    this.pileHit = null; // [{x,y,w,h}] 3단 컷 더미 터치 영역
    this.onPileTap = null;
    this.onWashFrame = null;
    this.onGatherDone = null;
    this.last = 0;
    this.dirty = true; // 다시 그릴 것이 있을 때만 그린다 (휴대폰 부담·스크롤 끊김 방지)
    this.visible = true;
    this._bindPointer();
    this.resize();
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((es) => { this.visible = es[0].isIntersecting; if (this.visible) this.dirty = true; }).observe(canvas);
    }
    const loop = (t) => {
      const dt = this.last ? Math.min(0.05, (t - this.last) / 1000) : 0;
      this.last = t;
      this._tick(dt, t);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    this._syncTouch();
  }

  // 테이블을 직접 문지를 때(워시)와 더미를 고를 때만 터치 스크롤을 막는다. 그 밖에는 테이블 위에서도 화면이 스크롤된다.
  _syncTouch() {
    this.canvas.style.touchAction = this.mode === "wash" ? "none" : "pan-y";
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(10, r.width), h = w * (TABLE.H / TABLE.W);
    this.canvas.style.height = `${h}px`;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.scale = (w * dpr) / TABLE.W;
    this.dirty = true;
  }

  // ---------------------------------------------------------------- 입력
  _toTable(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * TABLE.W, y: ((e.clientY - r.top) / r.height) * TABLE.H };
  }

  _bindPointer() {
    const c = this.canvas;
    c.addEventListener("pointerdown", (e) => {
      const p = this._toTable(e);
      if (this.pileHit && this.onPileTap) {
        const k = this.pileHit.findIndex((b) => b && Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.y - b.y) < b.h / 2);
        if (k >= 0) this.onPileTap(k);
        return;
      }
      if (this.mode !== "wash") return;
      c.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: p.x, y: p.y, vx: 0, vy: 0, t: e.timeStamp, r: e.pointerType === "mouse" ? 80 : 90 });
      e.preventDefault();
    });
    c.addEventListener("pointermove", (e) => {
      const h = this.pointers.get(e.pointerId);
      if (!h) return;
      const p = this._toTable(e);
      const dt = Math.max(4, e.timeStamp - h.t) / 1000;
      // 손 속도는 지수 평균으로 부드럽게
      h.vx = h.vx * 0.5 + ((p.x - h.x) / dt) * 0.5;
      h.vy = h.vy * 0.5 + ((p.y - h.y) / dt) * 0.5;
      h.x = p.x; h.y = p.y; h.t = e.timeStamp;
    });
    const up = (e) => this.pointers.delete(e.pointerId);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("pointerleave", up);
  }

  get isTouching() { return this.pointers.size > 0; }

  // ---------------------------------------------------------------- 상태 전환
  _sprite(id) {
    let s = this.sprites.get(id);
    if (!s) { s = { id, x: CX, y: CY, th: 0, z: 0, anim: null }; this.sprites.set(id, s); }
    return s;
  }

  stackPos(k, x = CX, y = CY) { // k: 아래에서 몇 번째
    return { x: x + k * STACK_DX, y: y - k * STACK_DY };
  }

  setStack(deck, x = CX, y = CY) {
    this.mode = "sprites";
    this.table = null;
    this.labels = [];
    const n = deck.length;
    deck.forEach((d, i) => {
      const s = this._sprite(d.id);
      const k = n - 1 - i;
      const p = this.stackPos(k, x, y);
      s.x = p.x; s.y = p.y; s.th = 0; s.z = k; s.anim = null;
    });
    this.dirty = true;
    this._syncTouch();
  }

  moveTo(id, x, y, th, z, delay, dur, now) {
    const s = this._sprite(id);
    s.anim = { fx: s.x, fy: s.y, fth: s.th, tx: x, ty: y, tth: th, t0: now + delay, dur, z, hop: 24 };
    this.dirty = true;
    return s.anim;
  }

  startWash(table) {
    this.table = table;
    this.mode = "wash";
    this.labels = [];
    this.pileHit = null;
    this._syncTouch();
  }

  startGather(onDone) {
    if (!this.table) return;
    this.table.beginGather();
    this.mode = "gather";
    this.pointers.clear();
    this._syncTouch();
    this.onGatherDone = onDone;
  }

  userHands() {
    return [...this.pointers.values()].map((h) => ({ x: h.x, y: h.y, vx: h.vx, vy: h.vy, r: h.r }));
  }

  // ---------------------------------------------------------------- 애니메이션
  wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

  // 워시 화면에서 넘어왔으면 지금 덱 모양 그대로 스프라이트로 옮긴다
  ensureStack(deck) {
    if (this.mode !== "sprites") this.setStack(deck);
  }

  async animateOverhand(before, packets, onPacket) {
    this.ensureStack(before);
    const n0 = before.length;
    const start = performance.now();
    // 오른손에 덱을 비스듬히 쥔다
    before.forEach((d, i) => { const k = n0 - 1 - i; const p = this.stackPos(k, CX + 130, CY - 10); this.moveTo(d.id, p.x, p.y, 0.1, k, 0, 220, start); });
    await this.wait(240);
    const now = performance.now();
    let i = 0, placed = 0, t = 0;
    const per = Math.max(110, Math.min(200, 2000 / packets.length)); // 슥- 탁, 슥- 탁
    for (const size of packets) {
      const ids = before.slice(i, i + size).map((d) => d.id);
      // 엄지로 끌어낸 뭉치를 높이 들었다가 왼손 더미 위로 떨어뜨린다. 뭉치 안 순서는 그대로
      for (let j = ids.length - 1; j >= 0; j--) {
        const k = placed + (ids.length - 1 - j);
        const p = this.stackPos(k, CX - 130, CY + 6);
        const a = this.moveTo(ids[j], p.x, p.y, -0.04, 200 + k, t, per * 0.9, now);
        a.hop = 70;
      }
      setTimeout(() => onPacket && onPacket(), t + per * 0.85);
      placed += ids.length; i += size; t += per;
    }
    await this.wait(t + per);
    return true;
  }

  // 덱을 테이블에 탁탁 쳐서 가지런히 맞춘다: 살짝 흐트러졌다가 두 번 탁, 탁
  async animateSquare(deck, onTap, x = CX, y = CY) {
    this.ensureStack(deck);
    const n = deck.length;
    for (let tap = 0; tap < 2; tap++) {
      const now = performance.now();
      deck.forEach((d, i) => {
        const k = n - 1 - i;
        const p = this.stackPos(k, x, y);
        const s = this._sprite(d.id);
        // 들어 올리면서 가장자리가 조금 어긋난다
        s.x = p.x + (Math.sin(k * 12.9898 + tap * 7) * 9); s.y = p.y - 26 + Math.cos(k * 78.233) * 3;
        s.th = Math.sin(k * 3.7 + tap) * 0.05;
        const a = this.moveTo(d.id, p.x, p.y, 0, k, 0, 130, now);
        a.hop = 0;
      });
      await this.wait(120);
      if (onTap) onTap();
      await this.wait(tap === 0 ? 150 : 90);
    }
    return true;
  }

  async animateRiffle(before, result) {
    this.ensureStack(before);
    const now = performance.now();
    const cut = result.cut;
    // 1) 반으로 나눈다
    const left = before.slice(0, cut), right = before.slice(cut);
    left.forEach((d, i) => { const k = left.length - 1 - i; const p = this.stackPos(k, CX - 170, CY); this.moveTo(d.id, p.x, p.y, -0.12, k, 0, 280, now); });
    right.forEach((d, i) => { const k = right.length - 1 - i; const p = this.stackPos(k, CX + 170, CY); this.moveTo(d.id, p.x, p.y, 0.12, k, 0, 280, now); });
    await this.wait(330);
    // 2) 아래부터 한 장씩 떨어지며 맞물린다
    const n = result.deck.length;
    const t1 = performance.now();
    for (let k = 0; k < n; k++) {
      const d = result.deck[n - 1 - k];
      const p = this.stackPos(k, CX, CY);
      this.moveTo(d.id, p.x, p.y, 0, 300 + k, k * 11, 160, t1);
    }
    await this.wait(n * 11 + 220);
    return true;
  }

  pilePositions() { return [CX + 290, CX, CX - 290]; } // 위 더미부터 왼쪽으로 내려놓는다 → 화면에선 오른쪽부터

  async animateCut(piles) {
    this.ensureStack(piles.flat());
    const now = performance.now();
    const xs = this.pilePositions();
    let t = 0;
    // 덱 위에서부터 떼어 왼쪽으로 놓는 전통 방식: 첫 더미(맨 위)가 오른쪽, 마지막 더미가 왼쪽
    piles.forEach((pile, pi) => {
      pile.forEach((d, i) => {
        const k = pile.length - 1 - i;
        const p = this.stackPos(k, xs[pi], CY + 10);
        this.moveTo(d.id, p.x, p.y, 0, 100 * pi + k, t, 320, now);
      });
      t += 260;
    });
    await this.wait(t + 360);
    this.pileHit = piles.map((pile, pi) => ({ x: xs[pi], y: CY, w: TABLE.CW * 1.9, h: TABLE.CH * 1.7 }));
    this.labels = piles.map((pile, pi) => ({ x: xs[pi], y: CY + TABLE.CH / 2 + 46, text: `${pile.length}장` }));
    this.dirty = true;
    return true;
  }

  markPile(k, order) { // 고른 순서 표시
    const lab = this.labels[k];
    if (lab) lab.badge = order;
    this.dirty = true;
  }

  async animateRestack(piles, order, result) {
    this.pileHit = null;
    const now = performance.now();
    // 마지막에 고른 더미부터 바닥에 놓고 그 위로 쌓는다 → 처음 고른 더미가 맨 위
    const n = result.length;
    let t = 0;
    for (let oi = order.length - 1; oi >= 0; oi--) {
      const pile = piles[order[oi]];
      pile.forEach((d) => {
        const idx = result.findIndex((x) => x.id === d.id);
        const k = n - 1 - idx;
        const p = this.stackPos(k, CX, CY);
        this.moveTo(d.id, p.x, p.y, 0, 400 + k, t, 300, now);
      });
      t += 300;
    }
    await this.wait(t + 340);
    this.labels = [];
    this.dirty = true;
    return true;
  }

  // ---------------------------------------------------------------- 그리기
  _tick(dt, now) {
    const active = this.mode === "wash" || this.mode === "gather";
    let animating = false;
    if (!active) for (const sp of this.sprites.values()) if (sp.anim) { animating = true; break; }
    if (active || animating) this.dirty = true;
    if (this.mode === "wash" && this.table) {
      this.table.step(dt, this.userHands());
      if (this.onWashFrame) this.onWashFrame(dt);
    } else if (this.mode === "gather" && this.table) {
      const done = this.table.gatherStep(dt * 1.6);
      if (done) {
        this.mode = "idle";
        this._syncTouch();
        const cb = this.onGatherDone; this.onGatherDone = null;
        if (cb) cb();
      }
    }
    if (this.dirty && this.visible) { this.dirty = false; this._draw(now); }
  }

  _drawCard(x, y, th, glow) {
    const { ctx } = this;
    const w = TABLE.CW, h = TABLE.CH;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(th);
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    if (this.back && this.back.complete) ctx.drawImage(this.back, -w / 2, -h / 2, w, h);
    else { ctx.fillStyle = "#2a1f55"; ctx.fillRect(-w / 2, -h / 2, w, h); }
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = glow ? "rgba(249,228,152,0.95)" : "rgba(212,175,55,0.75)";
    ctx.lineWidth = glow ? 3 : 1.4;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }

  _draw(now) {
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    // 벨벳 천
    const g = ctx.createRadialGradient(CX, CY, 40, CX, CY, 620);
    g.addColorStop(0, "#22184a"); g.addColorStop(0.6, "#120c2b"); g.addColorStop(1, "#06040f");
    ctx.fillStyle = g; ctx.fillRect(0, 0, TABLE.W, TABLE.H);
    ctx.strokeStyle = "rgba(212,175,55,0.13)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(CX, CY, 235, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([5, 6]); ctx.beginPath(); ctx.arc(CX, CY, 275, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2, b = ((k + 1) / 6) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(CX + Math.cos(a) * 235, CY + Math.sin(a) * 235); ctx.lineTo(CX + Math.cos(b) * 235, CY + Math.sin(b) * 235); ctx.stroke();
    }

    if ((this.mode === "wash" || this.mode === "gather" || this.mode === "idle") && this.table) {
      const B = this.table.bodies;
      const loose = B.filter((b) => !b.captured).sort((a, b) => a.z - b.z);
      const caught = B.filter((b) => b.captured).sort((a, b) => a.stackIndex - b.stackIndex);
      for (const b of caught) { const p = this.stackPos(b.stackIndex); this._drawCard(p.x, p.y, b.squareTh || 0); }
      for (const b of loose) this._drawCard(b.x, b.y, b.th);
      // 손 표시
      const hands = this.mode === "wash" ? (this.isTouching ? this.userHands() : this.table.autoHands) : [];
      for (const hd of hands) {
        const rg = ctx.createRadialGradient(hd.x, hd.y, 4, hd.x, hd.y, hd.r || 90);
        rg.addColorStop(0, "rgba(249,228,152,0.28)"); rg.addColorStop(1, "rgba(249,228,152,0)");
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(hd.x, hd.y, hd.r || 90, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      const list = [...this.sprites.values()];
      for (const s of list) {
        const a = s.anim;
        if (!a) continue;
        const t = (now - a.t0) / a.dur;
        if (t <= 0) continue;
        const e = ease(Math.min(1, t));
        s.x = a.fx + (a.tx - a.fx) * e; s.y = a.fy + (a.ty - a.fy) * e - Math.sin(Math.PI * Math.min(1, t)) * a.hop;
        s.th = a.fth + (a.tth - a.fth) * e;
        if (t >= 0.5) s.z = a.z;
        if (t >= 1) { s.anim = null; s.y = a.ty; }
      }
      list.sort((p, q) => p.z - q.z);
      for (const s of list) this._drawCard(s.x, s.y, s.th, false);
    }
    // 더미 장수와 고른 순서
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const l of this.labels) {
      ctx.font = "600 24px 'Noto Serif KR', serif";
      ctx.fillStyle = "rgba(249,228,152,0.92)";
      ctx.fillText(l.text, l.x, l.y);
      if (l.badge) {
        ctx.fillStyle = "#d4af37"; ctx.beginPath(); ctx.arc(l.x, l.y - TABLE.CH - 30, 24, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#0e0b20"; ctx.font = "700 26px sans-serif"; ctx.fillText(String(l.badge), l.x, l.y - TABLE.CH - 29);
      }
    }
  }
}

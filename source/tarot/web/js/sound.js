// 효과음 (Web Audio 합성) + 진동
export class SoundFX {
  constructor() { this.enabled = true; this.vibrate = true; this.ctx = null; }
  _ctx() {
    if (!this.ctx) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (A) this.ctx = new A();
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }
  _tone(type, f0, f1, vol, dur) {
    if (!this.enabled) return;
    try {
      const c = this._ctx(); if (!c) return;
      const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + dur + 0.01);
    } catch (e) { /* 소리 실패는 무시 */ }
  }
  // 카드가 천 위를 쓸리는 소리
  rustle(amount = 1) {
    if (!this.enabled) return;
    try {
      const c = this._ctx(); if (!c) return;
      const len = Math.floor(c.sampleRate * 0.08);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource(); src.buffer = buf;
      const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 2600; bp.Q.value = 0.7;
      const g = c.createGain(); g.gain.value = 0.05 * Math.min(1, amount);
      src.connect(bp); bp.connect(g); g.connect(c.destination); src.start();
    } catch (e) { /* 무시 */ }
  }
  // 카드 뭉치가 손바닥이나 테이블에 닿는 "탁": 짧은 마찰 잡음 + 낮은 울림
  slap(strength = 1) {
    if (this.enabled) {
      try {
        const c = this._ctx();
        if (c) {
          const len = Math.floor(c.sampleRate * 0.035);
          const buf = c.createBuffer(1, len, c.sampleRate);
          const d = buf.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
          const src = c.createBufferSource(); src.buffer = buf;
          const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1500 + Math.random() * 500; bp.Q.value = 1.1;
          const g = c.createGain(); g.gain.value = 0.35 * strength;
          src.connect(bp); bp.connect(g); g.connect(c.destination); src.start();
        }
      } catch (e) { /* 무시 */ }
      this._tone("sine", 140, 55, 0.09 * strength, 0.06);
    }
    this.buzz(12);
  }
  snap() { this._tone("sine", 150, 42, 0.11, 0.09); this.buzz(8); }
  tick() { this._tone("triangle", 220 + Math.random() * 120, 70, 0.03, 0.045); }
  chime(f = 528) { this._tone("sine", f, f * 1.498, 0.07, 0.38); }
  buzz(ms) { if (this.vibrate && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* 무시 */ } }
}

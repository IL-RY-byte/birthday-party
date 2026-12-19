// Весь звук синтезируется на лету: ни одного аудиофайла.
const BPM = 122, BEAT = 60 / BPM;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
// Happy Birthday: [нота, длительность в долях] — для шкатулки (3/4) и для танцпола (4/4)
const N = { G: 67, A: 69, B: 71, C: 72, D: 74, E: 76, F: 77, g: 79 };
const BOX = 'G.75 G.25 A1 G1 C1 B2 G.75 G.25 A1 G1 D1 C2 G.75 G.25 g1 E1 C1 B1 A1 F.75 F.25 E1 C1 D1 C3'.split(' ').map((s) => [N[s[0]], +s.slice(1)]);
const CLUB = 'G.75 G.25 A1 G1 C2 B3 G.75 G.25 A1 G1 D2 C3 G.75 G.25 g1 E1 C1 B1 A3 F.75 F.25 E1 C1 D2 C3'.split(' ').map((s) => [N[s[0]], +s.slice(1)]);
const CH = [[48, 64, 67, 71], [43, 62, 67, 71], [43, 65, 67, 71], [48, 64, 67, 72], [48, 64, 67, 70], [41, 65, 69, 72], [43, 65, 67, 71], [48, 64, 67, 72]];

export class Sound {
  constructor() { this.muted = false; this.mode = 'off'; this.fallback = performance.now() / 1000; }
  async start() {
    if (this.ctx) return; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      const c = this.ctx = new AC(); c.resume();
      this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : .8;
      const lim = c.createDynamicsCompressor(); lim.threshold.value = -8; lim.ratio.value = 8; lim.attack.value = .003; lim.release.value = .18;
      this.out.connect(lim).connect(c.destination);
      this.sfx = this.gain(1, this.out); this.music = this.gain(.8, this.out); this.duck = this.gain(1, this.music);
      const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const ir = c.createBuffer(2, c.sampleRate * 2.4, c.sampleRate);
      for (let k = 0; k < 2; k++) { const x = ir.getChannelData(k); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, 3.2); }
      this.rev = c.createConvolver(); this.rev.buffer = ir; this.rev.connect(this.gain(.5, this.out));
      this.timer = setInterval(() => this.tick(), 60);
    } catch { this.ctx = null; }
  }
  gain(v, to) { const g = this.ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  mute(m) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : .8, this.ctx.currentTime, .05); }
  suspend(s) { if (this.ctx) s ? this.ctx.suspend() : this.ctx.resume(); }

  osc(type, f, t, dur, vol, to, { a = .004, bend = 0, cut = 0, q = 1, cutEnd = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (bend) o.frequency.exponentialRampToValueAtTime(bend, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    let n = o; if (cut) { const f1 = c.createBiquadFilter(); f1.type = 'lowpass'; f1.Q.value = q; f1.frequency.setValueAtTime(cut, t); if (cutEnd) f1.frequency.exponentialRampToValueAtTime(cutEnd, t + dur); o.connect(f1); n = f1; }
    n.connect(g); [].concat(to).forEach((x) => g.connect(x)); o.start(t); o.stop(t + dur + .02); return o;
  }
  hiss(t, dur, vol, type, f, to, { q = .8, fEnd = 0, a = .002 } = {}) {
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), b = c.createBiquadFilter(); s.buffer = this.noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (fEnd) b.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(b).connect(g); [].concat(to).forEach((x) => g.connect(x)); s.start(t, Math.random()); s.stop(t + dur + .02);
  }
  get now() { return this.ctx.currentTime + .01; }

  // ── эффекты
  match() { if (!this.ctx) return; const t = this.now; this.hiss(t, .16, .35, 'highpass', 3200, this.sfx); this.hiss(t + .13, .7, .5, 'bandpass', 1400, this.sfx, { fEnd: 420, a: .05 }); }
  ignite(i) { if (!this.ctx) return; this.hiss(this.now, .35, .16, 'bandpass', 900 + i * 90, this.sfx, { fEnd: 300, a: .04 }); }
  puff() { if (!this.ctx) return; this.hiss(this.now, .5, .3, 'lowpass', 1800, [this.sfx, this.rev], { fEnd: 160, a: .02 }); }
  breath(v) { // непрерывный шум дыхания
    if (!this.ctx) return;
    if (!this.br) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = .5; this.br = this.gain(0, this.sfx); s.connect(f).connect(this.br); s.start(); }
    this.br.gain.setTargetAtTime(v * .3, this.ctx.currentTime, .06);
  }
  pop(big = 1) { if (!this.ctx) return; const t = this.now; this.hiss(t, .09, .8 * big, 'highpass', 700, [this.sfx, this.rev]); this.osc('sine', 320, t, .14, .6 * big, this.sfx, { bend: 60 }); }
  squeak() { if (!this.ctx) return; const t = this.now, f = 500 + Math.random() * 300; this.osc('sawtooth', f, t, .2, .05, this.sfx, { bend: f * 1.7, cut: 2400, q: 6 }); }
  rip() { if (!this.ctx) return; const t = this.now; for (let i = 0; i < 15; i++) this.hiss(t + i * .02 + Math.random() * .008, .03, .4, 'bandpass', 1900 + Math.random() * 2400, this.sfx, { q: 1.4 }); }
  tada() { if (!this.ctx) return; const t = this.now; [60, 64, 67, 72, 76].forEach((m, i) => this.osc('sawtooth', hz(m), t + i * .045, 1.3, .09, [this.sfx, this.rev], { cut: 4200, cutEnd: 700 })); }

  // ── музыка
  box() { if (!this.ctx) return; this.mode = 'box'; this.boxT = this.now + .5; this.boxI = 0; this.boxBus = this.gain(.9, this.music); this.boxOsc = []; }
  stopBox() { // шкатулка «выдыхается»
    if (!this.ctx || this.mode !== 'box') return; this.mode = 'hush'; const t = this.now;
    this.boxOsc.forEach((o) => { try { o.detune.linearRampToValueAtTime(-1400, t + 1.1); } catch { } }); this.boxBus.gain.linearRampToValueAtTime(0, t + 1.3);
  }
  quiet() { this.mode = 'off'; }
  riser(d) {
    if (!this.ctx) return; const t = this.now; this.mode = 'hush';
    this.hiss(t, d, .34, 'bandpass', 260, this.sfx, { fEnd: 7800, a: d * .94, q: 1.6 });
    this.osc('sawtooth', 110, t, d, .09, [this.sfx, this.rev], { a: d * .95, bend: 880, cut: 400, cutEnd: 6000 });
    let x = 0, st = BEAT; while (x < d - .1) { this.hiss(t + x, .1, .10 + .3 * x / d, 'bandpass', 1900, [this.sfx], { q: .7 }); if (x > d * .72) st = BEAT / 4; else if (x > d * .4) st = BEAT / 2; x += st; }
  }
  drop() {
    if (!this.ctx) return; const t = this.now; this.mode = 'club'; this.t0 = t; this.step = 0;
    this.osc('sine', 130, t, 1.6, 1, this.sfx, { bend: 28 }); this.hiss(t, 2.4, .5, 'lowpass', 9000, [this.sfx, this.rev], { fEnd: 300 });
  }
  // Время в долях такта: по нему танцует картинка
  beat() { return this.ctx && this.mode === 'club' ? Math.max(0, (this.ctx.currentTime - this.t0) / BEAT) : (performance.now() / 1000 - this.fallback) / BEAT; }

  tick() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    if (this.mode === 'box') while (this.boxT < c.currentTime + .25) {
      const [m, l] = BOX[this.boxI % BOX.length], t = this.boxT;
      for (const [k, v, d] of [[12, .16, 1.5], [24, .05, .8], [31.02, .018, .35]]) this.boxOsc.push(this.osc('sine', hz(m + k), t, d, v, [this.boxBus, this.rev], { a: .002 }));
      this.boxOsc = this.boxOsc.slice(-14); this.boxI++; this.boxT += l * .56; if (this.boxI % BOX.length === 0) this.boxT += 1.2;
    }
    if (this.mode === 'club') {
      if (this.t0 + this.step * BEAT / 4 < c.currentTime - 1) this.step = Math.ceil((c.currentTime - this.t0) / BEAT * 4); // вкладка спала
      while (this.t0 + this.step * BEAT / 4 < c.currentTime + .25) { this.clubStep(this.step, this.t0 + this.step * BEAT / 4); this.step++; }
    }
  }
  clubStep(s, t) {
    const bar = Math.floor(s / 16), q = s % 16, part = Math.floor(bar / 8) % 4, ch = CH[bar % 8], M = this.duck, R = this.rev;
    if (q % 4 === 0) {
      this.osc('sine', 155, t, .3, .95, this.music, { bend: 42, a: .001 }); this.hiss(t, .015, .25, 'highpass', 2500, this.music);
      this.duck.gain.setValueAtTime(.35, t); this.duck.gain.linearRampToValueAtTime(1, t + BEAT * .7);
    }
    if (q === 4 || q === 12) { for (const d of [0, .011, .024]) this.hiss(t + d, .16, .24, 'bandpass', 1500, [this.music, R], { q: .9 }); }
    if (q % 4 === 2) this.hiss(t, .13, .17, 'highpass', 8200, this.music); else this.hiss(t, .035, .05 + .03 * (q % 2), 'highpass', 9500, this.music);
    // октавный диско-бас
    if (q % 2 === 0) { const m = ch[0] - 12 + (q % 4 === 2 ? 12 : 0) + (q === 14 ? 7 - 12 : 0); this.osc('sawtooth', hz(m), t, .2, .30, M, { cut: 900, cutEnd: 160, q: 4 }); this.osc('sine', hz(m), t, .2, .25, M); }
    // аккорды
    if ([0, 3, 6, 10, 12].includes(q) && part !== 2) for (const m of ch.slice(1)) for (const d of [-.07, .07]) this.osc('sawtooth', hz(m + d), t, .17, .042, [M, R], { cut: 3400, cutEnd: 700, q: 2 });
    if (part === 2 && q % 2 === 0) this.osc('square', hz(ch[1 + (s / 2) % 3] + 12), t, .16, .035, [M, R], { cut: 2600 });
    // мелодия со второй восьмёрки (и сразу в первой — чтобы узнали)
    if (part !== 2) {
      const beat = ((s + 4) % 128) / 4; let x = 0;
      for (const [m, l] of CLUB) { if (Math.abs(x - beat) < .01) { const d = l * BEAT;
        this.osc('square', hz(m + 12), t, Math.min(d * .95, .9), .065, [M, R], { cut: 5200, cutEnd: 1500 }); this.osc('triangle', hz(m), t, Math.min(d, .9), .15, [M, R]);
        if (part === 3) this.osc('sawtooth', hz(m + 7.03 - 12), t, d * .8, .03, [M, R], { cut: 2400 }); } x += l; }
    }
    if (bar % 8 === 7 && q >= 12) this.hiss(t, .1, .22, 'bandpass', 1700 + q * 60, this.music);
    if (bar % 8 === 0 && q === 0 && bar) this.hiss(t, 1.6, .2, 'highpass', 5000, [this.music, R]);
  }
}

// Микрофон: дыхание — это громкий низкочастотный шум
export async function listenBlow(cb) {
  const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const c = new (window.AudioContext || window.webkitAudioContext)(), a = c.createAnalyser(); a.fftSize = 1024; a.smoothingTimeConstant = .5;
  c.createMediaStreamSource(st).connect(a); const d = new Uint8Array(a.frequencyBinCount); let on = true;
  const hzBin = c.sampleRate / 1024;
  (function f() { if (!on) return; a.getByteFrequencyData(d);
    const avg = (lo, hi) => { let s = 0, n = 0; for (let i = Math.max(1, lo / hzBin | 0); i < hi / hzBin; i++) { s += d[i]; n++; } return s / n / 255; };
    cb(Math.max(0, Math.min(1, (avg(40, 500) * .6 + avg(500, 4000) * .6 - .42) * 3))); requestAnimationFrame(f); })();
  return () => { on = false; st.getTracks().forEach((t) => t.stop()); c.close(); };
}

/* Music + sound effects. Everything is synthesized with Web Audio,
   unless BIRTHDAY.songUrl points to a real song. */
(function () {
  const N = (n) => 440 * Math.pow(2, (n - 69) / 12); // midi -> Hz

  class Sound {
    constructor() {
      this.ctx = null;
      this.musicOn = false;
      this.song = null;
      this.timer = null;
      this.step = 0;
      this.nextTime = 0;
    }

    init() {
      if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC());
      this.master = ctx.createGain();
      this.master.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 3;
      this.master.connect(comp).connect(ctx.destination);

      // reverb from generated impulse
      this.verb = ctx.createConvolver();
      const len = ctx.sampleRate * 2.8, ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
      }
      this.verb.buffer = ir;
      this.verbGain = ctx.createGain(); this.verbGain.gain.value = 0.5;
      this.verb.connect(this.verbGain).connect(this.master);

      this.musicBus = ctx.createGain(); this.musicBus.gain.value = 0;
      this.musicBus.connect(this.master); this.musicBus.connect(this.verb);
      this.fxBus = ctx.createGain(); this.fxBus.gain.value = 0.8;
      this.fxBus.connect(this.master); this.fxBus.connect(this.verb);

      const url = window.BIRTHDAY && window.BIRTHDAY.songUrl;
      if (url) {
        this.song = new Audio(url);
        this.song.loop = true; this.song.volume = 0.75;
      }
    }

    // music-box bell
    bell(freq, t, vol = 0.18, dur = 2.2, bus) {
      const ctx = this.ctx, out = bus || this.musicBus;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.connect(out);
      [[1, 1], [2.0, 0.28], [3.01, 0.12], [4.2, 0.05]].forEach(([m, a]) => {
        const o = ctx.createOscillator(), og = ctx.createGain();
        o.type = "sine"; o.frequency.value = freq * m; og.gain.value = a;
        o.connect(og).connect(g); o.start(t); o.stop(t + dur + 0.05);
      });
    }

    pad(freqs, t, dur, vol = 0.035) {
      const ctx = this.ctx;
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 900;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.8);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      f.connect(g).connect(this.musicBus);
      freqs.forEach((fr) => [-6, 6].forEach((det) => {
        const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = fr; o.detune.value = det;
        o.connect(f); o.start(t); o.stop(t + dur + 0.1);
      }));
    }

    // gentle I–V–vi–IV loop in C
    scheduler() {
      const ctx = this.ctx, beat = 60 / 74 / 2; // eighth notes
      const chords = [
        { pad: [48, 55, 64], arp: [60, 67, 72, 76, 79, 76, 72, 67] },
        { pad: [43, 55, 62], arp: [55, 62, 67, 71, 74, 71, 67, 62] },
        { pad: [45, 57, 64], arp: [57, 64, 69, 72, 76, 72, 69, 64] },
        { pad: [41, 53, 60], arp: [53, 60, 65, 69, 72, 69, 65, 60] }
      ];
      const melody = [ // sparse top line, one bar per chord pair of 8 steps (null = rest)
        [79, null, null, 76, null, null, 77, 76], [74, null, null, null, 71, null, 72, 74],
        [76, null, null, 72, null, null, 74, 76], [77, null, 76, null, 72, null, null, null]
      ];
      while (this.nextTime < ctx.currentTime + 0.25) {
        const bar = Math.floor(this.step / 8) % 4, s = this.step % 8, ch = chords[bar];
        const t = this.nextTime;
        if (s === 0) this.pad(ch.pad.map(N), t, beat * 8.4);
        this.bell(N(ch.arp[s]), t, s === 0 ? 0.11 : 0.07, 1.8);
        const cycle = Math.floor(this.step / 32) % 2;
        const m = melody[bar][s];
        if (cycle === 1 && m) this.bell(N(m + 12), t, 0.06, 2.6);
        this.nextTime += beat; this.step++;
      }
    }

    startMusic() {
      this.init(); if (!this.ctx) return;
      this.musicOn = true;
      if (this.song) {
        this.song.play().catch(() => {});
        return;
      }
      const now = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, now);
      this.musicBus.gain.linearRampToValueAtTime(0.9, now + 2);
      if (!this.timer) {
        this.nextTime = now + 0.1;
        this.timer = setInterval(() => this.scheduler(), 60);
      }
    }

    stopMusic() {
      this.musicOn = false;
      if (this.song) { this.song.pause(); return; }
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, now);
      this.musicBus.gain.linearRampToValueAtTime(0, now + 0.8);
      setTimeout(() => { if (!this.musicOn) { clearInterval(this.timer); this.timer = null; } }, 900);
    }

    toggle() { this.musicOn ? this.stopMusic() : this.startMusic(); return this.musicOn; }

    duck(on) {
      if (this.song) { this.song.volume = on ? 0.2 : 0.75; return; }
      if (!this.ctx || !this.musicOn) return;
      const now = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, now);
      this.musicBus.gain.linearRampToValueAtTime(on ? 0.15 : 0.9, now + 0.6);
    }

    // "Happy Birthday" melody (traditional, public domain) on music box
    happyBirthday() {
      this.init(); if (!this.ctx) return 0;
      this.duck(true);
      const q = 0.42, t0 = this.ctx.currentTime + 0.2;
      const song = [
        [67, .75], [67, .25], [69, 1], [67, 1], [72, 1], [71, 2],
        [67, .75], [67, .25], [69, 1], [67, 1], [74, 1], [72, 2],
        [67, .75], [67, .25], [79, 1], [76, 1], [72, 1], [71, 1], [69, 2],
        [77, .75], [77, .25], [76, 1], [72, 1], [74, 1], [72, 3]
      ];
      const bass = { 0: 48, 4: 52, 6: 43, 10: 43, 11: 48, 12: 48, 16: 53, 19: 53, 21: 48, 23: 43, 24: 48 };
      let t = t0;
      song.forEach(([n, d], i) => {
        this.bell(N(n + 12), t, 0.22, 2.4, this.fxBus);
        this.bell(N(n), t, 0.08, 2, this.fxBus);
        if (bass[i] !== undefined) this.bell(N(bass[i]), t, 0.12, 3, this.fxBus);
        t += d * q;
      });
      const total = (t - t0) * 1000 + 600;
      setTimeout(() => this.duck(false), total);
      return total;
    }

    chime(p = 1) {
      this.init(); if (!this.ctx) return;
      const t = this.ctx.currentTime;
      [84, 88, 91, 96].forEach((n, i) => this.bell(N(n) * p, t + i * 0.06, 0.06, 1.4, this.fxBus));
    }

    noise(dur, f0, f1, vol, type = "bandpass") {
      this.init(); if (!this.ctx) return;
      const ctx = this.ctx, t = ctx.currentTime;
      const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(); src.buffer = buf;
      const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = 0.8;
      f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.15);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f).connect(g).connect(this.fxBus); src.start(t);
    }

    blow() { this.noise(0.5, 1200, 300, 0.35); }
    whoosh() { this.noise(1.2, 300, 3000, 0.25); }
    pop() {
      this.init(); if (!this.ctx) return;
      const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(600, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.12);
      g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      o.connect(g).connect(this.fxBus); o.start(t); o.stop(t + 0.2);
    }
    boom() { this.noise(0.9, 400, 60, 0.3, "lowpass"); setTimeout(() => this.noise(0.6, 4000, 1500, 0.05), 80); }
  }

  window.Sound = new Sound();
})();

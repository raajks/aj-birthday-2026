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

    // soft felt-piano voice: a few partials, a quick hammer attack and a darkening tone
    piano(freq, t, vol = 0.12, dur = 3.2) {
      const ctx = this.ctx;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.3;
      lp.frequency.setValueAtTime(Math.min(9000, freq * 9), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(300, freq * 2), t + dur * 0.8);
      lp.connect(g).connect(this.musicBus);
      [[1, 1, "triangle"], [1, 0.6, "sine"], [2, 0.32, "sine"], [3, 0.1, "sine"], [4.02, 0.05, "sine"]].forEach(([m, a, type]) => {
        const o = ctx.createOscillator(), og = ctx.createGain();
        o.type = type; o.frequency.value = freq * m; o.detune.value = (Math.random() - 0.5) * 4;
        og.gain.value = a;
        o.connect(og).connect(lp); o.start(t); o.stop(t + dur + 0.05);
      });
    }

    // warm string pad: detuned saws, slow swell, gentle vibrato
    strings(freqs, t, dur, vol = 0.022) {
      const ctx = this.ctx;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400; lp.Q.value = 0.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + dur * 0.35);
      g.gain.linearRampToValueAtTime(vol * 0.8, t + dur * 0.8);
      g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
      lp.connect(g).connect(this.musicBus);
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 5; lg.gain.value = 4; lfo.connect(lg); lfo.start(t); lfo.stop(t + dur + 0.7);
      freqs.forEach((fr) => [-7, 7].forEach((det) => {
        const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = fr; o.detune.value = det;
        lg.connect(o.detune); o.connect(lp); o.start(t); o.stop(t + dur + 0.7);
      }));
    }

    // an original slow piano ballad (C major, 64 bpm, 16 bars ≈ 1 minute, loops)
    balladScore() {
      if (this._song) return this._song;
      // [bass root, chord tones for the left-hand arpeggio, string voicing]
      const C = (r, a, b, c) => ({ r, arp: [r, a, b, a, r + 12, a, b, a], pad: [a + 12, b + 12, c + 12] });
      const bars = [
        C(36, 43, 52, 55), C(35, 43, 50, 55), C(33, 40, 48, 52), C(31, 40, 47, 52),
        C(29, 36, 45, 48), C(28, 36, 43, 48), C(26, 33, 41, 48), C(31, 38, 47, 50),
        C(29, 36, 45, 48), C(31, 38, 47, 50), C(28, 35, 43, 47), C(33, 40, 48, 52),
        C(26, 33, 41, 45), C(31, 38, 47, 53), C(36, 43, 52, 55), C(36, 43, 52, 55)
      ];
      // melody: [midi, beats] per bar (null = rest)
      const mel = [
        [[76, 2], [79, 1], [76, 1]], [[74, 3], [71, 1]], [[72, 2], [76, 1], [81, 1]], [[79, 3], [76, 1]],
        [[81, 2], [79, 1], [77, 1]], [[76, 2], [72, 1], [76, 1]], [[77, 1.5], [76, 0.5], [74, 2]], [[74, 2], [71, 1], [79, 1]],
        [[81, 3], [84, 1]], [[83, 2], [81, 1], [79, 1]], [[79, 2], [76, 2]], [[81, 2], [84, 1], [83, 1]],
        [[81, 2], [77, 1], [81, 1]], [[79, 2], [74, 1], [77, 1]], [[76, 4]], [[72, 2], [null, 2]]
      ];
      const ev = [];
      bars.forEach((b, i) => {
        const t0 = i * 4;
        ev.push({ at: t0, k: "bass", n: b.r });
        ev.push({ at: t0, k: "pad", n: b.pad });
        b.arp.forEach((n, j) => ev.push({ at: t0 + j * 0.5, k: "lh", n, acc: j === 0 || j === 4 }));
        let at = t0;
        mel[i].forEach(([n, d]) => { if (n) ev.push({ at, k: "mel", n, d }); at += d; });
      });
      ev.sort((a, b) => a.at - b.at);
      return (this._song = { ev, beats: bars.length * 4 });
    }

    scheduler() {
      const ctx = this.ctx, beat = 60 / 64, S = this.balladScore();
      while (true) {
        const e = S.ev[this.step];
        const t = this.loopStart + e.at * beat + (Math.random() - 0.5) * 0.012; // a little human timing
        if (t > ctx.currentTime + 0.3) break;
        const loop2 = this.loops % 2 === 1;
        if (e.k === "bass") this.piano(N(e.n), t, 0.1, 5);
        else if (e.k === "lh") this.piano(N(e.n), t, (e.acc ? 0.05 : 0.035) * (0.9 + Math.random() * 0.2), 2.6);
        else if (e.k === "pad") this.strings(e.n.map(N), t, beat * 4, loop2 ? 0.026 : 0.016);
        else if (e.k === "mel") {
          this.piano(N(e.n), t, 0.13 * (0.92 + Math.random() * 0.16), Math.max(2.4, e.d * beat + 1.6));
          if (loop2) this.piano(N(e.n - 12), t + 0.01, 0.045, Math.max(2, e.d * beat + 1)); // octave below on the second pass
        }
        this.step++;
        if (this.step >= S.ev.length) { this.step = 0; this.loops++; this.loopStart += S.beats * beat; }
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
        this.loopStart = now + 0.15; this.step = 0; this.loops = 0;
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

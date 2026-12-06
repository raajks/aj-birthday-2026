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
      this.verb.buffer = makeIR(ctx);
      this.verbGain = ctx.createGain(); this.verbGain.gain.value = 0.5;
      this.verb.connect(this.verbGain).connect(this.master);

      // musicBus = music volume (fades / ducking). The pre-rendered song plays straight into it;
      // live-synthesised notes (fallback only) go through noteOut, which also feeds the reverb.
      this.musicBus = ctx.createGain(); this.musicBus.gain.value = 0;
      this.musicBus.connect(this.master);
      this.noteOut = ctx.createGain();
      this.noteOut.connect(this.musicBus); this.noteOut.connect(this.verb);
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
      lp.connect(g).connect(this.noteOut);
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
      lp.connect(g).connect(this.noteOut);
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

    // Render the whole ballad once into a seamless looping buffer, then just play that.
    // Playing a buffer costs almost nothing, so the music never stutters (phones were
    // choking on hundreds of live oscillators while the 3D scenes ran).
    // Everything (notes, strings, reverb) is synthesised directly in JavaScript, which is
    // far faster than rendering an offline Web Audio graph - about half a second.
    renderSong(opt = {}) {
      if (this._render && !opt.test) return this._render;
      const sr = opt.sr || 32000, beat = 60 / 64, S = this.balladScore();
      const L = Math.round(S.beats * beat * sr), TAIL = 6 * sr;
      const dry = new Float32Array(L + TAIL);
      const TWO_PI = Math.PI * 2;

      // one piano note (volume 1), cached by pitch + length
      const cache = new Map();
      const pianoNote = (midi, dur) => {
        const key = midi + "|" + dur.toFixed(2);
        if (cache.has(key)) return cache.get(key);
        const f = N(midi), n = Math.round(dur * sr), out = new Float32Array(n);
        const parts = [[1, 1.6], [2, 0.32], [3, 0.07], [4.02, 0.05]].filter(([m]) => f * m < sr / 2.2);
        // sine oscillators by recurrence: s[n+1] = 2cos(w)s[n] - s[n-1]
        const osc = parts.map(([m, a]) => { const w = (TWO_PI * f * m) / sr; return { c: 2 * Math.cos(w), s1: 0, s2: -Math.sin(w), a }; });
        const atk = Math.round(0.012 * sr), d1 = Math.round(0.5 * sr);
        const k2 = Math.pow(0.35, 1 / (d1 - atk)), k3 = Math.pow(0.0001 / 0.35, 1 / Math.max(1, n - d1));
        let fc = Math.min(9000, f * 9);
        const fcEnd = Math.max(300, f * 2), kf = Math.pow(fcEnd / fc, 1 / (0.8 * n));
        let env = 0, y = 0, lpa = 0;
        const fcStop = 0.8 * n, kf64 = Math.pow(kf, 64);
        for (let i = 0; i < n; i++) {
          let x = 0;
          for (let j = 0; j < osc.length; j++) { const o = osc[j]; const v = o.c * o.s1 - o.s2; o.s2 = o.s1; o.s1 = v; x += v * o.a; }
          if (i < atk) env = i / atk; else if (i < d1) env *= k2; else env *= k3;
          if ((i & 63) === 0) { lpa = 1 - Math.exp((-TWO_PI * fc) / sr); if (i < fcStop) fc *= kf64; }
          y += lpa * (x - y);
          out[i] = y * env;
        }
        cache.set(key, out);
        return out;
      };
      const add = (note, t, vol) => {
        const o = Math.round(t * sr);
        for (let i = 0; i < note.length && o + i < dry.length; i++) dry[o + i] += note[i] * vol;
      };
      // string pad: detuned saws with vibrato, slow swell, gentle low-pass
      const pad = (midis, t, dur, vol) => {
        const o = Math.round(t * sr), n = Math.round((dur + 0.6) * sr);
        const a = 1 - Math.exp((-TWO_PI * 1400) / sr);
        midis.forEach((m) => [-7, 7].forEach((cents) => {
          const f0 = N(m) * Math.pow(2, cents / 1200);
          let ph = Math.random(), y1 = 0, y2 = 0, inc = f0 / sr, env = 0;
          const e1 = dur * 0.35 * sr, e2 = dur * 0.8 * sr, lim = Math.min(n, dry.length - o);
          for (let i = 0; i < lim; i++) {
            if ((i & 31) === 0) {
              const tt = i / sr;
              inc = (f0 * (1 + 0.0023 * Math.sin(TWO_PI * 5 * tt))) / sr;
              env = i < e1 ? i / e1 : i < e2 ? 1 - (0.2 * (i - e1)) / (e2 - e1) : Math.max(0, 0.8 * (1 - (i - e2) / (n - e2)));
            }
            ph += inc; if (ph >= 1) ph -= 1;
            y1 += a * (2 * ph - 1 - y1); y2 += a * (y1 - y2);
            dry[o + i] += y2 * env * vol;
          }
        }));
      };
      for (const e of S.ev) {
        const t = 0.02 + e.at * beat + (Math.random() - 0.5) * 0.012;
        if (e.k === "bass") add(pianoNote(e.n, 5), t, 0.1);
        else if (e.k === "lh") add(pianoNote(e.n, 2.6), t, (e.acc ? 0.05 : 0.035) * (0.9 + Math.random() * 0.2));
        else if (e.k === "pad") pad(e.n, t, beat * 4, 0.02);
        else if (e.k === "mel") {
          add(pianoNote(e.n, Math.max(2.4, e.d * beat + 1.6)), t, 0.13 * (0.92 + Math.random() * 0.16));
          add(pianoNote(e.n - 12, Math.max(2, e.d * beat + 1)), t + 0.01, 0.03);
        }
      }

      // light algorithmic reverb (Schroeder: 4 damped combs + 2 allpasses per side), also gives stereo
      const reverb = (input, spread) => {
        const k = sr / 44100, out = new Float32Array(input.length);
        const combs = [1116, 1188, 1277, 1356].map((d) => ({ b: new Float32Array(Math.round((d + spread) * k)), i: 0, st: 0 }));
        const aps = [556, 441].map((d) => ({ b: new Float32Array(Math.round((d + spread) * k)), i: 0 }));
        const fb = 0.86, damp = 0.25, g = 0.03;
        for (let n = 0; n < input.length; n++) {
          const x = input[n] * g;
          let y = 0;
          for (let c = 0; c < 4; c++) {
            const C = combs[c], v = C.b[C.i];
            C.st = v * (1 - damp) + C.st * damp;
            C.b[C.i] = x + C.st * fb;
            if (++C.i >= C.b.length) C.i = 0;
            y += v;
          }
          for (let c = 0; c < 2; c++) {
            const A = aps[c], v = A.b[A.i];
            A.b[A.i] = y + v * 0.5;
            if (++A.i >= A.b.length) A.i = 0;
            y = v - y;
          }
          out[n] = y;
        }
        return out;
      };
      const result = new Promise((res) => setTimeout(res, 0)).then(() => {
        const wet = opt.noVerb ? null : [reverb(dry, 0), reverb(dry, 23)];
        const ch = [0, 1].map((c) => {
          const o = new Float32Array(L);
          for (let i = 0; i < dry.length; i++) o[i % L] += dry[i] * 0.9 + (wet ? wet[c][i] * 2.2 : 0);
          return o;
        });
        return { sr, L, ch };
      }).catch(() => null);
      if (!opt.test) this._render = result;
      return result;
    }

    playRendered() {
      this.renderSong().then((buf) => {
        if (!this.musicOn || this.src || !this.ctx) return;
        if (!buf) { this.startLive(); return; }
        if (!this._buf) {
          this._buf = this.ctx.createBuffer(2, buf.L, buf.sr);
          buf.ch.forEach((d, c) => this._buf.getChannelData(c).set(d));
        }
        const src = this.ctx.createBufferSource();
        src.buffer = this._buf; src.loop = true;
        src.connect(this.musicBus); src.start(this.ctx.currentTime + 0.05);
        this.src = src;
      });
    }

    startLive() {
      if (this.timer) return;
      this.loopStart = this.ctx.currentTime + 0.15; this.step = 0; this.loops = 0;
      this.timer = setInterval(() => this.scheduler(), 60);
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
      this.playRendered();
    }

    stopMusic() {
      this.musicOn = false;
      if (this.song) { this.song.pause(); return; }
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, now);
      this.musicBus.gain.linearRampToValueAtTime(0, now + 0.8);
      setTimeout(() => {
        if (this.musicOn) return;
        clearInterval(this.timer); this.timer = null;
        if (this.src) { try { this.src.stop(); } catch (e) {} this.src = null; }
      }, 900);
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

  function makeIR(ctx) {
    const len = Math.floor(ctx.sampleRate * 2.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    return ir;
  }

  window.Sound = new Sound();
  // prepare the music in the background shortly after the page has loaded
  addEventListener("load", () => setTimeout(() => {
    if (!(window.BIRTHDAY && window.BIRTHDAY.songUrl)) window.Sound.renderSong();
  }, 1200));
})();

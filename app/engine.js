/* Pocket sonar: the signal engine.

   The speaker plays a short rising chirp on an endless loop. The mic hears each
   chirp more than once: first straight across the phone (the direct path), then
   again off everything that reflects it. The gap between the two, at the speed
   of sound, is the distance. Because the direct path is the stopwatch's "go",
   the phone's own audio delay, which is unknown and large, cancels out.

   Plain script, no dependencies. Attaches window.Sonar. Also runs in Node, where
   the tests drive it with simulated rooms. */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;

  /* keepLo..keepHi is the band the engine listens to. The chirp itself sweeps a
     little wider (lo..hi), so that its fade in and out fall outside that band.
     It rises on purpose: a small speaker's distortion then lands before the
     direct path, where it can't be mistaken for an echo. */
  const BANDS = {
    chirp: { lo: 3300, hi: 13700, keepLo: 4000, keepHi: 13000, dur: 0.020, taper: 0.28, blind: 0.13 },
    quiet: { lo: 16400, hi: 21200, keepLo: 17000, keepHi: 20600, dur: 0.060, taper: 0.60, blind: 0.20 }
  };

  /* Metres per second in air at a temperature in Celsius. */
  function soundSpeed(tempC) {
    return 331.3 * Math.sqrt(1 + tempC / 273.15);
  }

  /* The chirp's value t seconds after it starts. */
  function chirpAt(t, b) {
    if (t <= 0 || t >= b.dur) return 0;
    const ramp = b.taper * b.dur / 2;
    const edge = Math.min(t, b.dur - t);
    const w = edge < ramp ? 0.5 - 0.5 * Math.cos(Math.PI * edge / ramp) : 1;
    return w * Math.sin(TAU * (b.lo * t + 0.5 * (b.hi - b.lo) / b.dur * t * t));
  }

  /* In-place radix-2 FFT. Swap the two arguments for the inverse. */
  class FFT {
    constructor(n) {
      const bits = Math.round(Math.log2(n));
      if (1 << bits !== n) throw new Error('FFT size must be a power of two');
      this.n = n;
      this.rev = new Uint32Array(n);
      for (let i = 0; i < n; i++) {
        let r = 0;
        for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
        this.rev[i] = r;
      }
      this.cos = new Float64Array(n / 2);
      this.sin = new Float64Array(n / 2);
      for (let i = 0; i < n / 2; i++) {
        this.cos[i] = Math.cos(-TAU * i / n);
        this.sin[i] = Math.sin(-TAU * i / n);
      }
    }
    run(re, im) {
      const n = this.n, rev = this.rev, cos = this.cos, sin = this.sin;
      for (let i = 0; i < n; i++) {
        const j = rev[i];
        if (j > i) {
          let t = re[i]; re[i] = re[j]; re[j] = t;
          t = im[i]; im[i] = im[j]; im[j] = t;
        }
      }
      for (let size = 2; size <= n; size <<= 1) {
        const half = size >> 1, step = n / size;
        for (let k = 0; k < half; k++) {
          const wr = cos[k * step], wi = sin[k * step];
          for (let i = k; i < n; i += size) {
            const j = i + half;
            const a = re[j], b = im[j];
            const xr = a * wr - b * wi, xi = a * wi + b * wr;
            re[j] = re[i] - xr; im[j] = im[i] - xi;
            re[i] += xr; im[i] += xi;
          }
        }
      }
    }
  }

  const ARM = 0.6;      // metres: nearer than this, an echo may be whoever holds the phone
  const CLOSE = 2;      // decibels: this close together, two echoes count as equally loud
  const LEAD = 48;      // cells around the direct path that go into the report

  function median(list) {
    const a = Float64Array.from(list).sort();
    return a.length ? a[a.length >> 1] : 0;
  }

  class Engine {
    constructor(opts) {
      const o = Object.assign({
        fs: 48000, band: 'chirp', period: 8192, tempC: 20,
        gap: 0.02,      // metres between the speaker and the mic in use
        trim: 0,        // metres added to every reading
        maxRange: 3,    // furthest echo to report
        viewRange: 0,   // furthest cell to keep for the display, if larger
        mode: 'measure'
      }, opts);
      this.fs = o.fs;
      this.band = BANDS[o.band];
      this.P = o.period;
      this.gap = o.gap;
      this.trim = o.trim;
      this.mode = o.mode;
      this.maxRange = o.maxRange;
      this.viewRange = o.viewRange;

      const P = this.P, M = this.M = P / 2, fs = this.fs, b = this.band;
      this.step = P / M;                       // audio samples per range cell
      this.half = new FFT(P / 2);              // real input, done as a half-size complex FFT
      this.inv = new FFT(M);
      this.hr = new Float64Array(P / 2);
      this.hi = new Float64Array(P / 2);
      this.zr = new Float64Array(M);
      this.zi = new Float64Array(M);

      // One loop of the transmitted signal.
      this.tx = new Float32Array(P);
      const len = Math.ceil(b.dur * fs);
      for (let n = 0; n < len; n++) this.tx[n] = chirpAt(n / fs, b);

      // Only the bins inside the kept band are ever computed.
      const k0 = this.k0 = Math.ceil(b.keepLo * P / fs);
      const k1 = Math.floor(Math.min(b.keepHi, fs * 0.47) * P / fs);
      const K = this.K = k1 - k0 + 1;
      this.twr = new Float64Array(K);
      this.twi = new Float64Array(K);
      for (let m = 0; m < K; m++) {
        this.twr[m] = Math.cos(-TAU * (k0 + m) / P);
        this.twi[m] = Math.sin(-TAU * (k0 + m) / P);
      }
      this.sr = new Float64Array(K);
      this.si = new Float64Array(K);

      // Pulse compression: undo the chirp's spectrum, then shape with a Hann
      // window so that one strong echo doesn't smear over its neighbours.
      this.fr = new Float64Array(K).fill(1);
      this.fi = new Float64Array(K);
      this._spectrum(this.tx);
      let top = 0, sum = 0;
      for (let m = 0; m < K; m++) top = Math.max(top, this.sr[m] ** 2 + this.si[m] ** 2);
      const fr = new Float64Array(K), fi = new Float64Array(K);
      for (let m = 0; m < K; m++) {
        const w = 0.5 - 0.5 * Math.cos(TAU * (m + 0.5) / K);
        const p = this.sr[m] ** 2 + this.si[m] ** 2, d = p + 1e-3 * top;
        fr[m] = w * this.sr[m] / d;
        fi[m] = -w * this.si[m] / d;
        sum += w * p / d;
      }
      for (let m = 0; m < K; m++) { fr[m] /= sum; fi[m] /= sum; }
      this.fr = fr; this.fi = fi;

      this.bgr = new Float64Array(M);          // what the room looks like when nothing moves
      this.bgi = new Float64Array(M);
      this.ring = null;                        // the phone's own ring, once learned
      this.sum = null;
      this.past = [];
      this.lead = new Float32Array(LEAD);
      this.tau = 0;
      this.locked = false;
      this.misses = 0;
      this.setTemp(o.tempC);
      this.resetBackground();
    }

    setTemp(tempC) {
      this.c = soundSpeed(tempC);
      this._ranges();
    }

    setMaxRange(m) {
      this.maxRange = m;
      if (m > this.viewRange) this._ranges();
    }

    _ranges() {
      this.cell = this.c * this.step / this.fs / 2;     // metres per range cell
      const far = Math.max(this.maxRange, this.viewRange) + 0.25;
      this.cells = Math.min(this.M >> 1, Math.ceil(far / this.cell));
      this.ringCells = Math.min(this.cells, Math.ceil(0.6 / this.cell));
      this.amp = new Float32Array(this.cells);
      this.thr = new Float32Array(this.cells);
      this.mean = new Float32Array(this.cells);
      this.meanOf = 0;
      this.bangs = 0;
      this.past = [];
      this.dt = this.P / this.fs;
      this.tracker = new Tracker(this.dt);
    }

    resetBackground() {
      this.bgCount = 0;
      this.bgr.fill(0);
      this.bgi.fill(0);
    }

    setMode(mode) {
      if (mode === this.mode) return;
      this.mode = mode;
      this.sum = null;
      this.meanOf = 0;
      this.resetBackground();
      this.tracker = new Tracker(this.dt);
    }

    /* Distance for an arrival x cells after the direct path. The echo's whole
       trip is that delay plus the speaker-to-mic gap the direct path covered. */
    rangeOf(x) {
      const L = 2 * this.cell * x + this.gap;
      return Math.sqrt(Math.max(0, (L * L - this.gap * this.gap) / 4)) + this.trim;
    }
    cellOf(r) {
      const q = Math.max(0, r - this.trim);
      return (Math.sqrt(4 * q * q + this.gap * this.gap) - this.gap) / (2 * this.cell);
    }

    /* Spectrum of one period of mic audio, in band, with the chirp undone. */
    _spectrum(x) {
      const P = this.P, N = P / 2, hr = this.hr, hi = this.hi;
      for (let i = 0, j = 0; i < N; i++, j += 2) { hr[i] = x[j]; hi[i] = x[j + 1]; }
      this.half.run(hr, hi);
      const K = this.K, k0 = this.k0, twr = this.twr, twi = this.twi;
      const fr = this.fr, fi = this.fi, sr = this.sr, si = this.si;
      for (let m = 0; m < K; m++) {
        const k = k0 + m, a = k % N, b = (N - k % N) % N;
        const er = 0.5 * (hr[a] + hr[b]), ei = 0.5 * (hi[a] - hi[b]);
        const or = 0.5 * (hi[a] + hi[b]), oi = -0.5 * (hr[a] - hr[b]);
        const xr = er + or * twr[m] - oi * twi[m];
        const xi = ei + or * twi[m] + oi * twr[m];
        sr[m] = xr * fr[m] - xi * fi[m];
        si[m] = xr * fi[m] + xi * fr[m];
      }
    }

    /* Back to time, with the moment `tau` (in samples) moved to cell zero. */
    _compress(tau) {
      const M = this.M, K = this.K, zr = this.zr, zi = this.zi, sr = this.sr, si = this.si;
      const a0 = TAU * this.k0 * tau / this.P, da = TAU * tau / this.P;
      let c = Math.cos(a0), s = Math.sin(a0);
      const dc = Math.cos(da), ds = Math.sin(da);
      for (let m = 0; m < K; m++) {
        zr[m] = sr[m] * c - si[m] * s;
        zi[m] = sr[m] * s + si[m] * c;
        const t = c * dc - s * ds;
        s = c * ds + s * dc;
        c = t;
      }
      zr.fill(0, K);
      zi.fill(0, K);
      this.inv.run(zi, zr);                    // swapped arguments: inverse
    }

    _peak(from, to) {
      const M = this.M, zr = this.zr, zi = this.zi;
      let best = -1, at = 0;
      for (let i = from; i < to; i++) {
        const j = (i + M) % M, p = zr[j] * zr[j] + zi[j] * zi[j];
        if (p > best) { best = p; at = i; }
      }
      const lg = i => { const j = (i + M) % M; return Math.log(zr[j] * zr[j] + zi[j] * zi[j] + 1e-30); };
      const l = lg(at - 1), m = lg(at), r = lg(at + 1), d = l - 2 * m + r;
      const frac = d < 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (l - r) / d)) : 0;
      let x = at + frac;
      if (x > M / 2) x -= M;
      return { x, amp: Math.sqrt(best) };
    }

    /* Typical level across the whole period, for judging whether a chirp was heard. */
    _floor(from, to, every) {
      const zr = this.zr, zi = this.zi, a = [];
      for (let i = from; i < to; i += every) a.push(Math.hypot(zr[i], zi[i]));
      return median(a);
    }

    /* How loud is the direct path in this block? Used to pick a speaker. */
    listen(block) {
      this._spectrum(block);
      this._compress(0);
      const g = this._peak(0, this.M);
      return { amp: g.amp, ratio: g.amp / (this._floor(0, this.M, 7) + 1e-12) };
    }

    /* One ping: exactly one period of mic audio in, everything known about it out. */
    process(block) {
      const M = this.M;
      let top = 0;
      for (let i = 0; i < block.length; i++) { const v = Math.abs(block[i]); if (v > top) top = v; }
      const out = { heard: false, clip: top > 0.985, level: top, motion: this.mode === 'motion' };

      this._spectrum(block);
      this._compress(this.tau);
      const all = this._peak(0, M);
      const ratio = all.amp / (this._floor(0, M, 7) + 1e-12);
      out.ratio = ratio;
      if (!(ratio > 8) || all.amp < 1e-7) {
        if (++this.misses > 3) this.locked = false;
        return out;
      }
      out.heard = true;

      // Hold on to the direct path. It only moves if the audio stream skipped.
      const near = this._peak(-3, 4);
      if (this.locked && near.amp > 0.45 * all.amp) {
        this.misses = 0;
        const slow = ++this.held > 6 && Math.abs(near.x) < 0.02;
        this.tau += near.x * this.step * (slow ? 0.25 : 1);
        if (!slow) this._compress(this.tau);
      } else {
        if (this.locked && ++this.misses < 2) { out.skipped = true; return out; }
        this.tau += all.x * this.step;
        for (let i = 0; i < 3; i++) {
          this._compress(this.tau);
          this.tau += this._peak(-2, 3).x * this.step;
        }
        this._compress(this.tau);
        this.locked = true;
        this.misses = 0;
        this.held = 0;
        this.sum = null;
      }
      this.tau = ((this.tau % this.P) + this.P) % this.P;

      // Everything from here on is relative to the direct path, so turning the
      // volume up or down changes nothing but the noise.
      const zr = this.zr, zi = this.zi;
      const ar = zr[0], ai = zi[0], a2 = ar * ar + ai * ai;
      out.direct = Math.sqrt(a2);
      const nr = ar / a2, ni = -ai / a2;
      for (let i = 0; i < M; i++) {
        const t = zr[i] * nr - zi[i] * ni;
        zi[i] = zr[i] * ni + zi[i] * nr;
        zr[i] = t;
      }

      // What's right around the direct path, for the report. Is it really the first to arrive?
      for (let i = 0; i < LEAD; i++) { const j = (i - LEAD / 2 + M) % M; this.lead[i] = Math.hypot(zr[j], zi[j]); }

      // Far beyond any useful echo, all that's left is noise and the room's tail.
      out.hush = this._floor(M * 0.5 | 0, M * 0.85 | 0, 5) + 1e-7;

      if (this.calWant > 0) this._calibrate();
      if (this.mode === 'motion') {
        if (!this._subtractStill(out)) return out;
        out.hush = this._floor(M * 0.5 | 0, M * 0.85 | 0, 5) + 1e-7;
      } else {
        this._learnRing(out);
        out.clean = this._subtractRing();
      }

      this._detect(out);
      if (this.mode === 'scan') return out;      // the phone is being swept around, so every ping stands by itself
      if (!out.motion) {
        if (!this._average()) { out.skipped = true; return out; }
        this._digIn(out);
      }
      const t = this.tracker.update(out.echoes, out.motion ? null : r => this._usual(r));
      out.tracks = t.tracks;
      out.primary = t.primary;
      out.rival = t.rival;
      return out;
    }

    /* Motion: learn the still room, subtract it, and keep what changed. */
    _subtractStill(out) {
      const M = this.M, zr = this.zr, zi = this.zi, br = this.bgr, bi = this.bgi;
      const LEARN = 8;
      if (this.bgCount < LEARN) {
        const k = 1 / ++this.bgCount;
        for (let i = 0; i < M; i++) { br[i] += (zr[i] - br[i]) * k; bi[i] += (zi[i] - bi[i]) * k; }
        out.learning = this.bgCount / LEARN;
        return false;
      }
      // If nearly everything changed at once, the phone itself was moved.
      let was = 0, now = 0;
      for (let i = this.cellOf(0.3) | 0; i < this.cells; i++) {
        was += br[i] * br[i] + bi[i] * bi[i];
        now += (zr[i] - br[i]) ** 2 + (zi[i] - bi[i]) ** 2;
      }
      this.moved = now > 0.8 * was ? (this.moved || 0) + 1 : 0;
      const k = 0.06;
      for (let i = 0; i < M; i++) {
        const r = zr[i], m = zi[i];
        zr[i] = r - br[i]; zi[i] = m - bi[i];
        br[i] += (r - br[i]) * k; bi[i] += (m - bi[i]) * k;
      }
      if (this.moved >= 4) {
        this.moved = 0;
        this.resetBackground();
        this.tracker = new Tracker(this.dt);
        out.learning = 0;
        out.phoneMoved = true;
        return false;
      }
      return true;
    }

    /* The phone's own ring: sound through its body and off the hand holding it.
       It is the same on every ping, so it can be learned and subtracted.

       By hand: average ten pings facing open space. */
    startCalibration() { this.calWant = 10; this.calSum = null; }
    clearCalibration() { this.ring = null; this.calWant = 0; this.calSum = null; this.past.length = 0; }
    _calibrate() {
      const n = this.ringCells;
      if (!this.calSum) this.calSum = { r: new Float64Array(n), i: new Float64Array(n) };
      const s = this.calSum;
      for (let i = 0; i < n; i++) { s.r[i] += this.zr[i] / 10; s.i[i] += this.zi[i] / 10; }
      if (--this.calWant === 0) { this.ring = { r: s.r, i: s.i, n: 99 }; this.calSum = null; }
    }

    /* On its own: when the far echoes have shifted since about a second ago, the
       phone is moving through the room. What stays put close in must then be the
       phone itself. While it is held still nothing is learned, so a real object
       sitting close by is never mistaken for it. */
    _learnRing(out) {
      const a = this.ringCells, b = Math.min(this.cells, a * 6), zr = this.zr, zi = this.zi, past = this.past;
      const now = { r: zr.slice(a, b), i: zi.slice(a, b), e: 0 };
      for (let i = 0; i < b - a; i++) now.e += now.r[i] ** 2 + now.i[i] ** 2;
      past.push(now);
      if (past.length <= Math.max(2, Math.round(0.8 / this.dt))) return;
      const was = past.shift();
      const hush = 3 * (b - a) * out.hush ** 2;
      if (now.e < hush || was.e < hush || now.r.length !== was.r.length) return;
      let same = 0;
      for (let i = 0; i < b - a; i++) same += now.r[i] * was.r[i] + now.i[i] * was.i[i];
      if (same > 0.5 * Math.sqrt(now.e * was.e)) return;
      if (!this.ring) this.ring = { r: new Float64Array(a), i: new Float64Array(a), n: 0 };
      const g = this.ring, k = Math.max(0.04, 1 / ++g.n);
      for (let i = 0; i < a; i++) { g.r[i] += (zr[i] - g.r[i]) * k; g.i[i] += (zi[i] - g.i[i]) * k; }
    }

    _subtractRing() {
      const g = this.ring, n = this.ringCells, fade = n * 0.3;
      if (!g || g.n < 14) return false;
      for (let i = 0; i < n; i++) {
        const w = i < n - fade ? 1 : (n - i) / fade;
        this.zr[i] -= g.r[i] * w;
        this.zi[i] -= g.i[i] * w;
      }
      return true;
    }

    /* How loud each distance has been over the last few seconds. Clutter flickers
       as the hand that holds the phone trembles, and a wall doesn't, so on average
       a wall stands out even where it's lost on single pings. Unlike in _digIn,
       what's added up is loudness only, which a trembling hand can't cancel out.
       If the whole picture has slid since the last ping, the phone is on the move,
       and the average slides along. If it matches nowhere, the phone points at
       something else by now, and the average starts over.

       A ping that's suddenly much louder all over has a bang in it, a tap or a
       voice. It's left out, and the answer is false. After three in a row it's no
       longer sudden, and the average starts over from there. */
    _average() {
      const n = this.cells, amp = this.amp, mean = this.mean, from = Math.min(n, Math.ceil(this.cellOf(ARM)));
      if (this.meanOf) {
        const match = d => {
          let s = 0;
          for (let i = Math.max(from, from + d), e = Math.min(n, n + d); i < e; i++) s += amp[i] * amp[i] * mean[i - d];
          return s;
        };
        let now = 0, before = 0, loud = 0, usual = 0;
        for (let i = from; i < n; i++) { now += amp[i] ** 4; before += mean[i] ** 2; loud += amp[i] ** 2; usual += mean[i]; }
        this.bangs = loud > 3 * usual ? this.bangs + 1 : 0;
        if (this.bangs && this.bangs <= 3) return false;
        const most = Math.round((0.06 + 0.85 * this.dt) / this.cell), still = match(0);
        let best = still, slide = 0;
        for (let d = -most; d <= most; d++) { const m = match(d); if (m > 1.15 * still && m > best) { best = m; slide = d; } }
        if (this.bangs || best < 0.3 * Math.sqrt(now * before)) this.meanOf = this.bangs = 0;
        else if (slide > 0) mean.copyWithin(from + slide, from, n - slide);
        else if (slide < 0) mean.copyWithin(from, from - slide, n);
      }
      const k = Math.max(0.06, 1 / ++this.meanOf);
      for (let i = 0; i < n; i++) mean[i] += (amp[i] * amp[i] - mean[i]) * k;
      return true;
    }
    _usual(r) {
      const i = Math.round(this.cellOf(r)), mean = this.mean;
      return 10 * Math.log10(Math.max(mean[i - 1] || 0, mean[i] || 0, mean[i + 1] || 0) + 1e-12);
    }

    /* Too noisy for single pings? Add them up. Echoes from a still scene line up
       and grow; noise doesn't. This only steps in when no single-ping echo stands
       out and it's noise that hides them, not a messy room, because adding pings
       together smears anything that moves, and a hand always does. */
    _digIn(out) {
      const n = this.M, zr = this.zr, zi = this.zi;
      if (!this.sum) this.sum = { r: new Float64Array(n), i: new Float64Array(n), n: 0, faint: 0 };
      const s = this.sum, k = Math.max(0.12, 1 / ++s.n);
      for (let i = 0; i < n; i++) { s.r[i] += (zr[i] - s.r[i]) * k; s.i[i] += (zi[i] - s.i[i]) * k; }
      s.faint = !out.noisy || out.echoes.some(e => e.over > 8 && e.r > 0.35) ? 0 : s.faint + 1;
      if (s.faint < 3 || s.n < 6) return;
      const single = out.echoes, loud = out.hush;
      zr.set(s.r);
      zi.set(s.i);
      const quiet = this._floor(n * 0.5 | 0, n * 0.85 | 0, 5) + 1e-7;
      if (quiet > 0.6 * loud) return;
      out.hush = quiet;
      out.summed = true;
      this._detect(out);
      for (const e of single) if (out.echoes.every(q => Math.abs(q.r - e.r) > 0.06)) out.echoes.push(e);
    }

    _detect(out) {
      const n = this.cells, amp = this.amp, thr = this.thr, zr = this.zr, zi = this.zi, noise = out.hush;

      // An echo fades with the length of its trip, so scale it back up by that.
      const gain0 = this.gap / 2, perCell = this.cell;
      for (let i = 0; i < n; i++) amp[i] = Math.hypot(zr[i], zi[i]) * (gain0 + perCell * i);

      // Local clutter level: medians of short blocks, joined by straight lines.
      const B = 28, blocks = Math.ceil(n / B), med = new Float64Array(blocks);
      for (let b = 0; b < blocks; b++) med[b] = median(amp.subarray(b * B, Math.min(n, (b + 1) * B)));
      const smooth = b => {
        const l = med[Math.max(0, b - 1)], m = med[b], r = med[Math.min(blocks - 1, b + 1)];
        return Math.min(Math.max(l, m), Math.max(m, r), Math.max(l, r));
      };
      // In a real room a wall can be hardly louder than what's around it, so the bar
      // is low, and the average sorts out the rest. Motion has no average, and a low
      // bar would show it ghosts of where somebody just was.
      const bar = out.motion ? 1.9 : 1.35;
      let hissy = 0;
      for (let b = 0; b < blocks; b++) {
        const here = smooth(b), next = smooth(Math.min(blocks - 1, b + 1));
        for (let i = b * B, e = Math.min(n, i + B), j = 0; i < e; i++, j++) {
          const mess = bar * (here + (next - here) * j / B), hiss = 3.6 * noise * (gain0 + perCell * i);
          if (hiss > mess) hissy++;
          thr[i] = Math.max(mess, hiss);
        }
      }

      out.noisy = hissy > n / 2;

      const blind = out.clean || out.motion ? this.band.blind * 0.7 : this.band.blind;
      const first = Math.max(2, Math.ceil(this.cellOf(blind + this.trim)));
      const last = Math.min(n - 2, Math.floor(this.cellOf(this.maxRange)));
      let found = [];
      for (let i = first; i <= last; i++) {
        const a = amp[i];
        if (a < thr[i] || a <= amp[i - 1] || a < amp[i + 1]) continue;
        const l = Math.log(amp[i - 1] + 1e-12), m = Math.log(a), r = Math.log(amp[i + 1] + 1e-12);
        const d = l - 2 * m + r, f = d < 0 ? 0.5 * (l - r) / d : 0;
        found.push({ r: this.rangeOf(i + f), db: 20 * Math.log10(a), over: 20 * Math.log10(a / thr[i]) });
      }
      // A strong echo has skirts. Don't report a bump on one as something new.
      found.sort((p, q) => q.db - p.db);
      const keep = [];
      for (const f of found) {
        if (keep.every(k => { const d = Math.abs(k.r - f.r); return d > 0.05 && k.db - f.db < 12 + d * 100; })) keep.push(f);
        if (keep.length === 8) break;
      }
      out.echoes = keep;
    }
  }

  /* Follows echoes from ping to ping, so a reading belongs to one object and a
     single bad ping can't jump it somewhere else. */
  class Tracker {
    constructor(dt) {
      this.dt = dt;
      this.tracks = [];
      this.next = 1;
      this.auto = null;
      this.pinned = null;
    }
    pin(r) {
      let best = null;
      for (const t of this.tracks) if (t.sure && (!best || Math.abs(t.r - r) < Math.abs(best.r - r))) best = t;
      this.pinned = best ? best.id : null;
      return best;
    }
    unpin() { this.pinned = null; }

    /* `usual` tells how loud a distance has been lately, if that's known. */
    update(echoes, usual) {
      const dt = this.dt, free = echoes.slice();
      const order = this.tracks.slice().sort((a, b) => (b.sure - a.sure) || (b.db - a.db));
      for (const t of order) {
        const want = t.r + t.v * dt, gate = 0.06 + 0.85 * dt + 0.03 * t.miss;
        let best = -1, cost = Infinity;
        for (let i = 0; i < free.length; i++) {
          const d = Math.abs(free[i].r - want);
          if (d > gate) continue;
          const c = d / gate + Math.abs(free[i].db - t.db) / 30;
          if (c < cost) { cost = c; best = i; }
        }
        if (best < 0) {
          t.miss++;
          t.v *= 0.6;
          t.r = Math.max(0, t.r + t.v * dt);
          continue;
        }
        const e = free.splice(best, 1)[0], err = e.r - want;
        if (t.hits === 1) {
          t.v = 0.8 * (e.r - t.r) / dt;        // two sightings give a first speed
          t.r = e.r;
        } else {
          // Small surprises are jitter and get smoothed. Large ones are movement.
          const big = Math.min(1, Math.abs(err) / 0.06);
          t.r = want + (0.45 + 0.45 * big) * err;
          t.v += (0.10 + 0.45 * big) * err / dt;
        }
        t.v = Math.max(-3, Math.min(3, t.v));
        t.db += 0.3 * (e.db - t.db);
        t.over += 0.3 * (e.over - t.over);
        t.hits++;
        t.miss = 0;
        t.sure = t.sure || t.hits >= 3;
        t.log.push(e.r);
        if (t.log.length > 8) t.log.shift();
      }
      this.tracks = this.tracks.filter(t => t.miss <= (t.sure ? 5 : 1));
      for (const e of free) {
        if (this.tracks.some(t => Math.abs(t.r - e.r) < 0.04)) continue;
        this.tracks.push({ id: this.next++, r: e.r, v: 0, db: e.db, over: e.over, hits: 1, miss: 0, sure: false, log: [e.r] });
      }
      // Two tracks that ran together are one object: keep the one seen longer.
      for (let i = 0; i < this.tracks.length; i++) {
        for (let j = this.tracks.length - 1; j > i; j--) {
          const p = this.tracks[i], q = this.tracks[j];
          if (Math.abs(p.r - q.r) < 0.03) {
            const lose = p.hits >= q.hits ? q : p;
            if (this.pinned === lose.id) this.pinned = (lose === p ? q : p).id;
            this.tracks.splice(this.tracks.indexOf(lose), 1);
            if (lose === p) { i--; break; }
          }
        }
      }

      const sure = this.tracks.filter(t => t.sure);
      let main = this.pinned && sure.find(t => t.id === this.pinned), rival = null;
      if (this.pinned && !main) this.pinned = null;
      if (!main) {
        // Loud is good, and loud for a while is better. Inside about 40 cm the
        // phone's own ring is the likelier explanation.
        const score = t => (usual ? usual(t.r) + (t.id === this.auto ? 2 : 0) : t.db + 0.5 * Math.min(10, t.over) + (t.id === this.auto ? 3.5 : 0))
          - 14 * Math.max(0, Math.min(1, (0.42 - t.r) / 0.28)) - 2 * t.miss;
        let top = -Infinity;
        for (const t of sure) if (score(t) > top) { top = score(t); main = t; }
        if (usual && main) {
          // Where walls meet, their corner sends sound back about as loudly as they
          // do, and it's always farther away. So among the loudest, take the nearest.
          if (main.r > ARM) for (const t of sure) if (t.r > ARM && t.r < main.r && score(t) >= top - CLOSE) main = t;
          // Is another one about as loud? Then say so, because this may be the wrong one.
          let next = score(main) - CLOSE;
          for (const t of sure) if (t !== main && t.r > ARM && score(t) >= next) { next = score(t); rival = t; }
        }
        this.auto = main ? main.id : null;
      }
      if (main) {
        // Follow a real move at once, and let small jitter average out.
        const gap = main.r - (main.show ?? main.r);
        main.show = Math.abs(gap) > 0.06 ? main.r : (main.show ?? main.r) + gap * (0.25 + 8 * Math.abs(gap));
        // Steadiness: jitter around a straight line through the last few readings.
        const q = main.log, n = q.length, mx = (n - 1) / 2, my = q.reduce((s, v) => s + v, 0) / n;
        let xy = 0, xx = 0;
        q.forEach((v, i) => { xy += (i - mx) * (v - my); xx += (i - mx) ** 2; });
        const tilt = xx ? xy / xx : 0;
        main.spread = Math.sqrt(q.reduce((s, v, i) => s + (v - my - tilt * (i - mx)) ** 2, 0) / n);
      }
      const copy = t => ({ id: t.id, r: t.r, v: t.v, db: t.db, over: t.over, miss: t.miss, hits: t.hits, show: t.show ?? t.r, spread: t.spread ?? 0 });
      const tracks = sure.sort((a, b) => a.r - b.r).map(copy);
      const copyOf = t => t ? tracks.find(k => k.id === t.id) : null;
      return { tracks, primary: copyOf(main), rival: copyOf(rival) };
    }
  }

  /* Cuts the endless mic stream into single pings. Once the direct path is found
     it slides the cut so each block starts just before its own chirp, which keeps
     one ping's echoes together. */
  class Framer {
    constructor(engine) {
      this.engine = engine;
      this.P = engine.P;
      this.buf = new Float32Array(this.P * 4);
      this.block = new Float32Array(this.P);
      this.end = 0;
      this.at = 0;
      this.tap = null;      // while set, blocks go here instead of to the engine
    }
    /* `behind` is true when the phone can't keep up: whole pings are then skipped. */
    push(chunk, each, behind) {
      const P = this.P, buf = this.buf, cap = buf.length, e = this.engine;
      for (let i = 0, w = this.end % cap; i < chunk.length; i++) {
        buf[w] = chunk[i];
        if (++w === cap) w = 0;
      }
      this.end += chunk.length;
      const late = Math.floor((this.end - this.at) / P) - 2;
      if (late > 0) this.at += late * P;
      while (this.end - this.at >= P) {
        if (behind) { this.at += P; continue; }
        for (let i = 0, r = this.at % cap; i < P; i++) {
          this.block[i] = buf[r];
          if (++r === cap) r = 0;
        }
        if (this.tap) { this.at += P; this.tap(this.block); continue; }
        const out = e.process(this.block);
        this.at += P;
        if (e.locked) {
          const off = e.tau - P * 0.04;
          if (Math.abs(off) > P * 0.02) { const s = Math.round(off); this.at += s; e.tau -= s; }
        }
        each(out);
      }
    }
  }

  /* One period of what a mic would hear, for the demo and the tests. Each path is
     { t: seconds after the direct path, g: loudness }. `start` is in samples. */
  function simulate(out, { fs, band, start, paths, noise = 0, random = Math.random }) {
    const P = out.length, b = BANDS[band], len = b.dur * fs;
    for (let i = 0; i < P; i++) out[i] = noise ? noise * (random() + random() + random() - 1.5) * 2 : 0;
    for (const p of paths) {
      const s = start + p.t * fs;
      for (let n = Math.ceil(s), e = s + len; n < e; n++) out[((n % P) + P) % P] += p.g * chirpAt((n - s) / fs, b);
    }
    return out;
  }

  root.Sonar = { Engine, Tracker, Framer, FFT, BANDS, soundSpeed, chirpAt, simulate, median };
})(typeof window === 'undefined' ? globalThis : window);

// A pretend phone in a pretend room, for testing app/engine.js without a browser.
// It's unkind on purpose: the speaker rings, the body of the phone leaks sound, clocks
// drift, audio drops out, and there's noise.
import '../../app/engine.js';

export const S = globalThis.Sonar;
export const GAP = 0.02; // metres between the pretend speaker and the pretend mic
export const SPEED_OF_SOUND = 343.21; // metres a second at 20 °C. Not taken from the engine, so that a mistake there shows

// Random numbers that come out the same on every run.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// The chirp as a small speaker would really play it: a few resonances, each with its own decay.
// Made at 8 times the sample rate, so that it can be placed between samples.
export function voicedChirp(fs, bandName, seed) {
  const OS = 8;
  const F = fs * OS;
  const b = S.BANDS[bandName];
  const r = rng(seed);
  const n = Math.ceil((b.dur + 0.012) * F);
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = S.chirpAt(i / F, b);

  const span = b.keepHi - b.keepLo;
  const modes = Array.from({ length: 5 }, (_, i) => ({
    f: b.keepLo - 0.15 * span + 1.3 * span * (i + r()) / 5,
    q: 4 + 8 * r(),
    g: (r() < 0.5 ? -1 : 1) * (0.25 + 0.45 * r()),
  }));
  const y = Float64Array.from(x);
  for (const m of modes) {
    const w = 2 * Math.PI * m.f / F;
    const al = Math.sin(w) / (2 * m.q);
    const a0 = 1 + al;
    const b0 = al / a0;
    const a1 = -2 * Math.cos(w) / a0;
    const a2 = (1 - al) / a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) {
      const o = b0 * x[i] - b0 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = o;
      y[i] += m.g * 2 * o;
    }
  }
  return { OS, y };
}

// What the mic hears over `pings` chirps. pathsAt(k) gives the echoes of chirp k, each as
// { t: seconds after the direct path, g: loudness next to the direct path }.
export function stream({
  fs = 48000, band = 'chirp', P = 8192, pings = 30, pathsAt, noise = 0, seed = 1,
  drift = 0,          // how much faster the speaker's clock runs than the mic's
  offset = 3333.37,   // samples until the first chirp arrives, standing in for the audio delay
  direct = 0.35, bits = 16,
  drop = null,        // { at, n }: samples that go missing
}) {
  const r = rng(seed * 977 + 5);
  const N = Math.ceil(P * (pings + 2) + offset);
  const x = new Float64Array(N);
  const { OS, y } = voicedChirp(fs, band, seed);
  const add = (pos, g) => {
    for (let n = Math.ceil(pos); n < N; n++) {
      const q = (n - pos) * OS;
      const i = q | 0;
      if (i + 1 >= y.length) break;
      if (n >= 0) x[n] += g * (y[i] + (y[i + 1] - y[i]) * (q - i));
    }
  };
  // Sound that leaks through the phone's own body
  const body = Array.from({ length: 14 }, (_, i) => ({
    t: 0.00006 + i * 0.00013 + r() * 0.0001,
    g: (r() < 0.5 ? -1 : 1) * 0.5 * Math.exp(-i / 2.6) * (0.5 + r()),
  }));
  for (let k = -1; k < pings + 2; k++) {
    const t0 = offset + k * P * (1 + drift);
    add(t0, direct);
    for (const b of body) add(t0 + b.t * fs, direct * b.g * 0.35);
    for (const p of pathsAt(Math.max(0, k))) add(t0 + p.t * fs, direct * p.g);
  }
  // Hiss, and more of it at the low end, as in a real room
  let lp = 0;
  for (let n = 0; n < N; n++) {
    const w = (r() + r() + r() + r() - 2) * 1.73;
    lp += 0.06 * (w - lp);
    x[n] += noise * (0.5 * w + 3 * lp);
  }
  const q = 2 ** (bits - 1);
  const out = new Float32Array(N);
  for (let n = 0; n < N; n++) out[n] = Math.max(-1, Math.min(1, Math.round(x[n] * q) / q));
  if (!drop) return out;
  return Float32Array.from([...out.subarray(0, drop.at), ...out.subarray(drop.at + drop.n)]);
}

// A flat wall r metres off the speaker end.
export const wall = (r, c, k = 0.8) => {
  const L = Math.sqrt(4 * r * r + GAP * GAP);
  return { t: (L - GAP) / c, g: k * GAP / L * 1.6 };
};
// Something small, like a hand or a person. It fades twice as fast with distance.
export const blob = (r, c, k = 0.35) => {
  const w = wall(r, c, 1);
  return { t: w.t, g: w.g * k / Math.max(0.3, r) };
};

// A room with one wall to measure, plus ordinary clutter: whoever holds the phone, the floor,
// the ceiling, a side wall and furniture. Everything trembles a little, as in a hand.
export function scene(seed, { tremor = 0.0015, near = 0.3, far = 5.5 } = {}) {
  const c = SPEED_OF_SOUND;
  const r = rng(seed * 31 + 7);
  const R = near + (far - near) * r();
  const body = 0.32 + 0.2 * r();
  const floor = 0.9 + 0.5 * r();
  const ceil = 1.2 + 0.6 * r();
  const side = 1 + 3 * r();
  const ph = Array.from({ length: 6 }, () => r() * 6.28);
  const at = (k) => {
    const w = (i) => tremor * (Math.sin(k * 0.9 + ph[i]) + Math.sin(k * 2.3 + ph[(i + 3) % 6]));
    return [
      wall(R + w(0), c, 0.8),
      blob(body + w(1), c, 0.22),
      wall(floor + w(2), c, 0.22),
      wall(ceil + w(3), c, 0.2),
      wall(side + w(4), c, 0.25),
      ...Array.from({ length: 24 }, (_, i) => {
        const q = 0.8 + i * 0.35 + 0.3 * Math.sin(i * 7.7 + ph[0]);
        return wall(q, c, 0.07 * Math.exp(-i / 9) * (Math.sin(i * 3.1 + ph[1])));
      }),
    ];
  };
  return { R, at };
}

// Feeds a stream through the engine in short runs, the way the page does.
export function run(x, opts, chunk = 1024) {
  const e = new S.Engine({ gap: GAP, ...opts });
  const f = new S.Framer(e);
  const all = [];
  for (let i = 0; i < x.length; i += chunk) f.push(x.subarray(i, i + chunk), (r) => all.push(r));
  return { e, all };
}

// A pretend room as messy as a real one. Its walls reflect each other, so it has corners and echoes
// of echoes, and it's full of things. How loud everything is was set so that the sonar hears about
// what a real phone heard: see "Heard by a real phone" in docs/reference.md.
import { S, GAP, SPEED_OF_SOUND, rng, voicedChirp } from './rig.mjs';

const REACH = 24; // metres, there and back: as far as echoes are followed
export const LOUD = { chirp: 0.035, quiet: 0.054 }; // an echo off a hard wall 1 m away, next to the direct path

// How loud the phone is toward something, next to straight ahead. High sounds are beamed more.
export const BEAM = {
  chirp: (cosine) => 0.3 + 0.7 * (1 + cosine) / 2,
  quiet: (cosine) => 0.12 + 0.88 * ((1 + cosine) / 2) ** 1.5,
};

// Two walls facing each other make a row of mirror images of the phone. For each: how far along it
// is, what the bounces left of the sound, and whether it faces the other way.
export function mirrors(place, size, [back, front]) {
  const row = [];
  for (let n = -Math.ceil(REACH / size / 2); n <= Math.ceil(REACH / size / 2); n++) {
    row.push({ away: 2 * n * size, left: (back * front) ** Math.abs(n), way: 1 });
    row.push({ away: 2 * n * size - 2 * place, left: back ** Math.abs(n - 1) * front ** Math.abs(n), way: -1 });
  }
  return row;
}

// A room with the phone in somebody's hand, pointing roughly at a wall `R` metres away. pathsAt(k)
// gives the echoes of chirp k, as in rig.mjs.
export function messyRoom(seed, band, { near = 0.6, far = 4.5 } = {}) {
  const r = rng(seed * 101 + 13);
  const from = (a, b) => a + (b - a) * r();
  const c = SPEED_OF_SOUND;
  const beam = BEAM[band];

  const R = from(near, far);
  const size = [R + from(0.6, 3.1), from(2.6, 5.4), from(2.4, 2.75)];
  const phone = [size[0] - R, from(0.7, size[1] - 0.7), from(0.95, 1.35)];
  // What each surface gives back: behind and ahead, left and right, floor and ceiling
  const hard = [[from(0.55, 0.9), from(0.75, 0.95)], [from(0.55, 0.95), from(0.55, 0.95)], [from(0.25, 0.85), from(0.7, 0.95)]];
  const yaw = from(-0.2, 0.2), pitch = from(-0.2, 0.2); // nobody aims perfectly
  const aim = [Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch)];

  // Furniture and everything else, but none of it within reach: whoever holds a phone out has some
  // room around them, and the real reports show next to nothing between 2 and 4 feet.
  const mess = from(0.3, 1); // from tidy to cluttered
  const thing = (loud) => ({ place: size.map((side) => side * r()), loud: r() < 0.5 ? -loud : loud });
  const things = [
    ...Array.from({ length: 160 }, () => thing(0.35 * (0.2 + r() ** 3))),
    ...Array.from({ length: 500 }, () => thing(mess * (0.5 + r()))),
  ].filter(({ place }) => Math.hypot(...place.map((v, i) => v - phone[i])) > 1.1);
  things.push({ place: [phone[0] - from(0.38, 0.48), phone[1], phone[2]], loud: 0.5 }); // whoever holds it

  // A hand trembles by a millimetre, and wanders by a centimetre.
  const phase = Array.from({ length: 9 }, () => from(0, 6.28));
  const where = (k) => phone.map((v, i) => v + 0.0012 * (Math.sin(k * 0.9 + phase[i]) + Math.sin(k * 2.3 + phase[i + 3])) + 0.008 * Math.sin(k * 0.13 + phase[i + 6]));

  const pathsAt = (k) => {
    const at = where(k), paths = [];
    const [xs, ys, zs] = at.map((v, i) => mirrors(v, size[i], hard[i]));
    for (const x of xs) for (const y of ys) for (const z of zs) {
      const trip = Math.hypot(x.away, y.away, z.away);
      if (trip < 0.1 || trip > REACH) continue;
      const comes = (x.away * aim[0] + y.away * aim[1] + z.away * aim[2]) / trip;
      const leaves = -(x.way * x.away * aim[0] + y.way * y.away * aim[1] + z.way * z.away * aim[2]) / trip;
      paths.push({ t: (trip - GAP) / c, g: LOUD[band] / (trip / 2) * x.left * y.left * z.left * beam(leaves) * beam(comes) });
    }
    for (const { place, loud } of things) {
      const way = place.map((v, i) => v - at[i]), d = Math.hypot(...way);
      const toward = beam((way[0] * aim[0] + way[1] * aim[1] + way[2] * aim[2]) / d);
      paths.push({ t: (2 * d - GAP) / c, g: LOUD[band] / d * toward ** 2 * 0.35 * loud / Math.max(0.3, d) });
    }
    return paths;
  };
  return { R, pathsAt };
}

// The phone's own ring, fading the way it did on a real one: strong up to 4 inches, gone by 2 feet.
function ownRing(seed) {
  const r = rng(seed * 7 + 3);
  return Array.from({ length: 46 }, (_, i) => {
    const ms = 0.08 + 0.07 * i + 0.05 * r();
    const db = ms < 1 ? -12 - 22 * ms : -34 - 7 * (ms - 1);
    return { t: ms / 1000, g: (r() < 0.5 ? -1 : 1) * 10 ** (db / 20) * (0.6 + 0.8 * r()) };
  });
}

// A spike that falls between two samples, spread over the 16 around it
const TAPS = 16, STEPS = 64;
const SPIKE = Array.from({ length: STEPS + 1 }, (_, step) => Float64Array.from({ length: TAPS }, (_, i) => {
  const x = i - TAPS / 2 + 1 - step / STEPS;
  return x ? Math.sin(Math.PI * x) / (Math.PI * x) * (0.5 + 0.5 * Math.cos(2 * Math.PI * x / TAPS)) : 1;
}));

// What the mic hears over `pings` chirps, at 48 kHz. Every path becomes one spike in a long row, and
// then the whole row gets the shape of the chirp in one go. So a room can have thousands of paths.
export function hear({ band, P = 8192, pings = 24, pathsAt, seed = 1, noise = 0.0002, direct = 0.3 }) {
  const fs = 48000, start = 3333.37, N = P * (pings + 3);
  const row = new Float64Array(N);
  const put = (at, g) => {
    const whole = Math.floor(at), spike = SPIKE[Math.round((at - whole) * STEPS)];
    for (let i = 0, n = whole - TAPS / 2 + 1; i < TAPS; i++, n++) if (n >= 0 && n < N) row[n] += g * spike[i];
  };
  const ring = ownRing(seed);
  for (let k = -1; k < pings + 2; k++) {
    const t0 = start + k * P;
    put(t0, direct);
    for (const { t, g } of ring) put(t0 + t * fs, direct * g);
    for (const { t, g } of pathsAt(Math.max(0, k))) put(t0 + t * fs, direct * g);
  }

  const { OS, y: fine } = voicedChirp(fs, band, seed);
  const F = 16384, fft = new S.FFT(F), length = Math.floor(fine.length / OS), run = F - length;
  const chirpRe = new Float64Array(F), chirpIm = new Float64Array(F);
  for (let n = 0; n < length; n++) chirpRe[n] = fine[n * OS] / F;
  fft.run(chirpRe, chirpIm);
  const sound = new Float64Array(N + F);
  for (let at = 0; at < N; at += run) {
    const part = row.subarray(at, at + run);
    if (part.every((v) => v === 0)) continue;
    const re = new Float64Array(F), im = new Float64Array(F);
    re.set(part);
    fft.run(re, im);
    for (let i = 0; i < F; i++) {
      const a = re[i], b = im[i];
      re[i] = a * chirpRe[i] - b * chirpIm[i];
      im[i] = a * chirpIm[i] + b * chirpRe[i];
    }
    fft.run(im, re); // swapped, so it runs backwards
    for (let i = 0; i < F; i++) sound[at + i] += re[i];
  }

  const r = rng(seed * 31 + 1);
  let low = 0;
  return Float32Array.from({ length: N }, (_, n) => {
    const hiss = (r() + r() + r() + r() - 2) * 1.73;
    low += 0.06 * (hiss - low);
    return Math.max(-1, Math.min(1, Math.round((sound[n] + noise * (0.5 * hiss + 3 * low)) * 32768) / 32768));
  });
}

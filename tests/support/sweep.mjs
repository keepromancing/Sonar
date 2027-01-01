// Somebody stands in a messy room, holds a phone out at arm's length, and sweeps it over the walls,
// the floor and the ceiling while turning around. What the scanner gets to hear, and where it points.
import { GAP, SPEED_OF_SOUND, rng } from './rig.mjs';
import { LOUD, BEAM, mirrors } from './messy-room.mjs';

const REACH = 24, TURN = Math.PI / 180;

// open: how many of the four walls are missing, as where a room opens into the next one.
// The phone's angles come as a browser gives them: a little late, and slowly drifting.
export function sweepRoom(seed, { seconds = 24, open = 0, mess } = {}) {
  const r = rng(seed * 211 + 7), from = (a, b) => a + (b - a) * r(), c = SPEED_OF_SOUND, band = 'chirp', beam = BEAM[band];
  const size = [from(2.7, 5.6), from(2.7, 5), from(2.35, 2.8)];
  const body = [from(1.1, size[0] - 1.1), from(1.1, size[1] - 1.1), from(1.2, 1.5)]; // z: the shoulder
  const hard = [[from(0.6, 0.95), from(0.6, 0.95)], [from(0.6, 0.95), from(0.6, 0.95)], [from(0.3, 0.85), from(0.7, 0.95)]];
  const gone = [[0, 0], [0, 1], [1, 0], [1, 1]].sort(() => r() - 0.5).slice(0, open);
  for (const [axis, side] of gone) hard[axis][side] = 0.04;

  const clutter = mess ?? from(0.3, 1);
  const thing = (loud) => ({ place: size.map((side) => side * r()), loud: r() < 0.5 ? -loud : loud });
  const things = [
    ...Array.from({ length: 160 }, () => thing(0.35 * (0.2 + r() ** 3))),
    ...Array.from({ length: 500 }, () => thing(clutter * (0.5 + r()))),
  ].filter(({ place }) => Math.hypot(...place.map((v, i) => v - body[i])) > 1.2); // room for an arm to swing

  // The gesture: one turn, the tip going up and down, neither very evenly. An arm isn't a stick.
  const arm = from(0.58, 0.72), aside = from(0.05, 0.2), turns = from(1, 1.15), waves = from(2.6, 4.4), tilt = from(42, 62) * TURN;
  const way = r() < 0.5 ? 1 : -1, begins = from(0, 360) * TURN, p = Array.from({ length: 12 }, () => from(0, 6.28));
  const drift = from(-3, 3) * TURN, late = from(0.0, 0.04);
  const aim = (t) => {
    const s = Math.max(0, Math.min(1, t / seconds));
    const yaw = begins + way * (2 * Math.PI * turns * s + 0.15 * Math.sin(2 * Math.PI * 2 * s + p[0]));
    const pitch = tilt * Math.sin(2 * Math.PI * waves * s + 0.4 * Math.sin(2 * Math.PI * s + p[1])) + 0.06 * Math.sin(t * 1.7 + p[2]);
    return [yaw, pitch];
  };
  const toward = ([yaw, pitch]) => [Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch)];
  const where = (t) => {
    const a = aim(t), u = toward(a), reach = arm + 0.025 * Math.sin(t * 1.1 + p[3]);
    const side = [Math.sin(a[0]), -Math.cos(a[0]), 0]; // the shoulder goes around the spine
    return { u, at: body.map((v, i) => v + reach * u[i] + aside * side[i] + 0.035 * Math.sin(t * 0.45 + p[4 + i]) + 0.012 * Math.sin(t * 1.9 + p[7 + i])) };
  };
  const P = 8192, fs = 48000;
  const pathsAt = (k, period = P) => {
    const { u, at } = where(k * period / fs), paths = [];
    const [xs, ys, zs] = at.map((v, i) => mirrors(v, size[i], hard[i]));
    for (const x of xs) for (const y of ys) {
      if (x.left * y.left < 0.01) continue;
      for (const z of zs) {
        const trip = Math.hypot(x.away, y.away, z.away);
        if (trip < 0.1 || trip > REACH) continue;
        const comes = (x.away * u[0] + y.away * u[1] + z.away * u[2]) / trip;
        const leaves = -(x.way * x.away * u[0] + y.way * y.away * u[1] + z.way * z.away * u[2]) / trip;
        paths.push({ t: (trip - GAP) / c, g: LOUD[band] / (trip / 2) * x.left * y.left * z.left * beam(leaves) * beam(comes) });
      }
    }
    for (const { place, loud } of things) {
      const v = place.map((q, i) => q - at[i]), d = Math.hypot(...v);
      if (d < 0.25) continue;
      paths.push({ t: (2 * d - GAP) / c, g: LOUD[band] / d * beam((v[0] * u[0] + v[1] * u[1] + v[2] * u[2]) / d) ** 2 * 0.35 * loud / Math.max(0.3, d) });
    }
    // Whoever holds it, right behind the phone all the time
    const chest = at.map((v, i) => body[i] + (i < 2 ? 0.06 * Math.sin(p[i]) : -0.1) - v), d = Math.hypot(...chest);
    paths.push({ t: (2 * d - GAP) / c, g: LOUD[band] / d * beam((chest[0] * u[0] + chest[1] * u[1] + chest[2] * u[2]) / d) ** 2 * 0.35 * 0.5 / Math.max(0.3, d) });
    return paths;
  };
  // What the page believes about where the phone pointed
  const pointed = (t) => toward([aim(t - late)[0] + drift * t / seconds, aim(t - late)[1]]);
  const surfaces = [
    { n: [1, 0, 0], d: size[0] - body[0], name: 'wall' }, { n: [0, 1, 0], d: size[1] - body[1], name: 'wall' },
    { n: [-1, 0, 0], d: body[0], name: 'wall' }, { n: [0, -1, 0], d: body[1], name: 'wall' },
    { n: [0, 0, -1], d: body[2], name: 'floor' }, { n: [0, 0, 1], d: size[2] - body[2], name: 'ceiling' },
  ];
  for (const [axis, side] of gone) surfaces[side ? axis : axis + 2].gone = true;
  return { size, body, surfaces, pathsAt, pointed, seconds, arm: Math.hypot(arm, aside), lean: Math.atan2(aside, arm), clutter };
}

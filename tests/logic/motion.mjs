// Motion mode: empty rooms should stay quiet, and people should show up where they are.
import { S, stream, blob, run, scene } from '../support/rig.mjs';

const c = S.soundSpeed(20);
const dt = 8192 / 48000; // seconds between pings
const still = (seed) => {
  const { at } = scene(seed, { tremor: 0 });
  return () => at(0);
};
const watch = (band, seed, pings, pathsAt) => run(stream({ band, pathsAt, noise: 0.003, pings, seed }), { band, mode: 'motion', maxRange: 3.1 }).all;

for (const band of ['chirp', 'quiet']) {
  console.log(band);
  {
    let pings = 0, alarms = 0;
    for (let seed = 1; seed <= 8; seed++) {
      for (const o of watch(band, seed, 120, still(seed))) if (o.tracks) { pings++; if (o.primary) alarms++; }
    }
    console.log(`   empty rooms: false movement on ${alarms} of ${pings} pings`);
  }
  {
    let right = 0, pings = 0;
    const pos = (k) => (k < 25 ? null : 2.0 + 0.9 * Math.cos((k - 25) * dt * 0.9));
    for (let seed = 1; seed <= 8; seed++) {
      const room = still(seed);
      watch(band, seed, 110, (k) => (pos(k) == null ? room() : [...room(), blob(pos(k), c, 0.3)])).forEach((o, k) => {
        if (k <= 30 || k >= 108) return;
        pings++;
        if (o.primary && Math.abs(o.primary.show - pos(k)) < 0.2) right++;
      });
    }
    console.log(`   someone pacing between 1.1 and 2.9 m: in the right place on ${right} of ${pings} pings (${Math.round(100 * right / pings)}%)`);
  }
  for (const d of [0.8, 1.5, 2.5]) {
    let seen = 0, pings = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const room = still(seed);
      for (const o of watch(band, seed, 100, (k) => [...room(), blob(d + 0.004 * Math.sin(k * dt * 2 * Math.PI * 0.25), c, 0.3)]).slice(20)) {
        pings++;
        if (o.tracks?.some((t) => Math.abs(t.r - d) < 0.12)) seen++;
      }
    }
    console.log(`   someone sitting still at ${d} m, only breathing: seen on ${Math.round(100 * seen / pings)}% of pings`);
  }
  {
    const one = still(3), other = still(5);
    const all = watch(band, 3, 90, (k) => (k < 50 ? one() : other()));
    console.log(`   phone moved at ping 50: noticed at ${all.findIndex((o) => o.phoneMoved)}, watching again by ${all.findIndex((o, k) => k > 52 && o.tracks && !o.primary)}`);
  }
}

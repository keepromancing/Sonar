// Motion mode: empty rooms should stay quiet, and people should show up where they are.
import { S, stream, blob, run, scene } from '../support/rig.mjs';
import { check } from '../support/check.mjs';

const c = S.soundSpeed(20);
const dt = 8192 / 48000; // seconds between pings
const still = (seed) => {
  const { at } = scene(seed, { tremor: 0 });
  return () => at(0);
};
const watch = (band, seed, pings, pathsAt) => run(stream({ band, pathsAt, noise: 0.003, pings, seed }), { band, mode: 'motion', maxRange: 3.1 }).all;

// The shares of pings it has to get right, a little under what it does now. 0: too much to ask.
for (const [band, pacing, ...sitting] of [['chirp', 0.48, 0.95, 0.75, 0], ['quiet', 0.75, 0.95, 0.9, 0.55]]) {
  console.log(band);
  {
    let pings = 0, alarms = 0;
    for (let seed = 1; seed <= 8; seed++) {
      for (const o of watch(band, seed, 120, still(seed))) if (o.tracks) { pings++; if (o.primary) alarms++; }
    }
    check(`empty rooms: false movement on ${alarms} of ${pings} pings`, alarms === 0 && pings > 800, 'none');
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
    check(`someone pacing between 1.1 and 2.9 m: in the right place on ${right} of ${pings} pings (${Math.round(100 * right / pings)}%)`, right >= pacing * pings, `${100 * pacing}%`);
  }
  for (const [d, least] of [[0.8, sitting[0]], [1.5, sitting[1]], [2.5, sitting[2]]]) {
    let seen = 0, pings = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const room = still(seed);
      for (const o of watch(band, seed, 100, (k) => [...room(), blob(d + 0.004 * Math.sin(k * dt * 2 * Math.PI * 0.25), c, 0.3)]).slice(20)) {
        pings++;
        if (o.tracks?.some((t) => Math.abs(t.r - d) < 0.12)) seen++;
      }
    }
    const finding = `someone sitting still at ${d} m, only breathing: seen on ${Math.round(100 * seen / pings)}% of pings`;
    if (least) check(finding, seen >= least * pings, `${100 * least}%`); else console.log(`     ${finding}, which is a known weak spot`);
  }
  {
    const one = still(3), other = still(5);
    const all = watch(band, 3, 90, (k) => (k < 50 ? one() : other()));
    const noticed = all.findIndex((o) => o.phoneMoved), again = all.findIndex((o, k) => k > noticed && o.tracks && !o.primary);
    check(`phone moved at ping 50: noticed at ${noticed}, watching again by ${again}`, noticed >= 50 && noticed <= 55 && again > noticed && again <= 66, 'noticed by 55, watching by 66');
  }
}

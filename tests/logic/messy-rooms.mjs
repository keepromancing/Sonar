// Rooms as messy as real ones, with the phone in somebody's hand. How often does the big number show
// the wall it points at?
//   node tests/logic/messy-rooms.mjs         60 rooms for each sound and range
//   node tests/logic/messy-rooms.mjs 300 -v  more rooms, and what it heard in the ones it got wrong
import { run, rng } from '../support/rig.mjs';
import { messyRoom, hear } from '../support/messy-room.mjs';

const N = +(process.argv[2] || 60);
const show = process.argv.includes('-v');

for (const band of ['chirp', 'quiet']) {
  for (const [range, P, maxRange, far] of [['10 ft', 8192, 3.05, 2.7], ['20 ft', 16384, 6.1, 4.5]]) {
    let right = 0, near = 0;
    const wrong = [];
    for (let seed = 1; seed <= N; seed++) {
      const { R, pathsAt } = messyRoom(seed, band, { far });
      const { all } = run(hear({ band, P, pathsAt, seed }), { band, period: P, maxRange, viewRange: 6.3 });
      const { primary, tracks = [] } = all.at(-1);
      if (primary && Math.abs(primary.show - R) < 0.05) { right++; continue; }
      if (primary && primary.show < R) near++;
      wrong.push(`  room ${seed}: wall at ${R.toFixed(2)} m, read ${primary ? primary.show.toFixed(2) : 'nothing'}, heard ${tracks.map((t) => t.r.toFixed(2)).join(' ')}`);
    }
    console.log(`${band}, ${range}: right wall in ${right} of ${N} rooms, something nearer in ${near}, something farther or nothing in ${N - right - near}`);
    if (show && wrong.length) console.log(wrong.join('\n'));
  }
}

// A bang, a fifth of a second long. Does the number let go of the wall afterwards?
for (const band of ['chirp', 'quiet']) {
  let rooms = 0, lost = 0;
  for (let seed = 1; seed <= N / 3; seed++) {
    const { R, pathsAt } = messyRoom(seed, band, { far: 2.7 });
    const x = hear({ band, pathsAt, seed, pings: 50, direct: 0.02 }), r = rng(seed);
    for (let n = 30 * 8192; n < 30 * 8192 + 9600; n++) x[n] += 0.04 * (r() - 0.5);
    const { all } = run(x, { band, maxRange: 3.05, viewRange: 6.3 });
    const off = (o) => o.primary && Math.abs(o.primary.show - R) > 0.05;
    if (!all[27].primary || off(all[27])) continue; // it wasn't on the wall to begin with
    rooms++;
    if (all.slice(28, 46).filter(off).length > 1) lost++;
  }
  console.log(`${band}, a bang: the number left the wall in ${lost} of ${rooms} rooms`);
}

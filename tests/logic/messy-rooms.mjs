// Rooms as messy as real ones, with the phone in somebody's hand. How often does the big number show
// the wall it points at?
//   node tests/logic/messy-rooms.mjs         60 rooms for each sound and range
//   node tests/logic/messy-rooms.mjs 300 -v  more rooms, and what it heard in the ones it got wrong
import { run } from '../support/rig.mjs';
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

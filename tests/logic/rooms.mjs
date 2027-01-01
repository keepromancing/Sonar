// Many random phones in many random rooms. Each room has one wall to measure and ordinary
// clutter around it. How often does the engine read the right one, and how closely?
//   node tests/logic/rooms.mjs        200 rooms for each sound
//   node tests/logic/rooms.mjs 50 -v  fewer rooms, and what it heard in the ones it got wrong
import { stream, run, scene } from '../support/rig.mjs';
import { check } from '../support/check.mjs';

const N = +(process.argv[2] || 200);
const show = process.argv.includes('-v');

for (const [band, typical] of [['chirp', 2], ['quiet', 4]]) {
  const errors = [];
  const wrong = [];
  for (let seed = 1; seed <= N; seed++) {
    const { R, at } = scene(seed);
    const { all } = run(stream({ band, pathsAt: at, noise: 0.002, pings: 24, seed }), { band, maxRange: 6.1 });
    const { primary, tracks = [] } = all.at(-1);
    if (primary && Math.abs(primary.show - R) < 0.04) errors.push(Math.abs(primary.show - R) * 1000);
    else wrong.push(`  room ${seed}: wall at ${R.toFixed(2)} m, read ${primary ? primary.show.toFixed(2) : 'nothing'}, heard ${tracks.map((t) => t.r.toFixed(2)).join(' ')}`);
  }
  errors.sort((a, b) => a - b);
  const at = (share) => errors[Math.floor(errors.length * share)] ?? Infinity;
  check(`${band}: right wall in ${errors.length} of ${N} rooms`, errors.length >= 0.97 * N, '97% of them');
  check(`${band}: typical error ${at(0.5).toFixed(1)} mm, 95% under ${at(0.95).toFixed(1)} mm`, at(0.5) < typical && at(0.95) < 12, `under ${typical} mm, and 95% under 12`);
  if (show && wrong.length) console.log(wrong.join('\n'));
}

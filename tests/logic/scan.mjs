// The 3D scanner: somebody sweeps a phone over a messy room. Is the room it makes the right one?
//   node tests/logic/scan.mjs 100 -v   more rooms, and each of them on its own
// The scanner's weights and bars were chosen on rooms 1 to 460. These are others.
import { S, GAP, rng } from '../support/rig.mjs';
import { hear } from '../support/messy-room.mjs';
import { sweepRoom } from '../support/sweep.mjs';
import { rescan } from '../support/rescan.mjs';
import { check } from '../support/check.mjs';
const { Scanner, pack } = globalThis.Scan;

const ROOMS = +process.argv.slice(2).find((word) => +word) || 40;
const P = 8192;
const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1] ?? NaN;

function scan(seed, options) {
  const room = sweepRoom(seed, options);
  const sound = hear({ band: 'chirp', P, pings: Math.floor(room.seconds * 48000 / P), pathsAt: room.pathsAt, seed });
  const engine = new S.Engine({ gap: GAP, band: 'chirp', period: P, mode: 'scan', maxRange: 6, viewRange: 7.9 });
  const framer = new S.Framer(engine), scanner = new Scanner({ cell: engine.cell });
  for (let i = 0; i < sound.length; i += 1024) {
    framer.push(sound.subarray(i, i + 1024), (out) => {
      if (out.heard && !out.skipped) scanner.add(room.pointed((framer.at - P + engine.tau - 3333) / 48000), engine.amp);
    });
  }
  return { room, scanner };
}

// What it found, next to what's there. A wall counts when it's within 16 cm and faces the right way.
function judge(room, found) {
  const turn = [Math.cos(room.lean), -Math.sin(room.lean)]; // the arm starts beside the spine, so all directions are off by the same bit
  const sides = (found?.sides ?? []).filter((side) => side?.sure > 0).map(({ n, d }) => ({ d, n: [n[0] * turn[0] - n[1] * turn[1], n[0] * turn[1] + n[1] * turn[0], n[2]] }));
  const fits = (side, real) => !real.gone && side.n.reduce((t, v, i) => t + v * real.n[i], 0) > 0.96 && Math.abs(side.d - real.d) < 0.16;
  const real = room.surfaces.filter((surface) => !surface.gone);
  const [long, wide, high] = found?.dims ?? [], [x, y, z] = room.size;
  const swapped = long && wide && Math.abs(long.m - x) + Math.abs(wide.m - y) > Math.abs(long.m - y) + Math.abs(wide.m - x); // no wall is the first one
  const sizes = [[long, swapped ? y : x], [wide, swapped ? x : y], [high, z]].filter(([d]) => d?.sure).map(([d, true_]) => Math.abs(d.m - true_));
  return {
    found: real.filter((surface) => sides.some((side) => fits(side, surface))).length, of: real.length,
    wrong: sides.filter((side) => !real.some((surface) => fits(side, surface))).length, sizes, arm: found ? Math.abs(found.arm - room.arm) : NaN,
  };
}
function several(count, first, options) {
  const all = Array.from({ length: count }, (_, i) => {
    const { room, scanner } = scan(first + i, options), score = judge(room, scanner.room());
    if (process.argv.includes('-v')) console.log(`      room ${first + i}: ${score.found} of ${score.of}, ${score.wrong} wrong, sizes off by ${score.sizes.map((s) => (s * 100).toFixed(1)).join(', ')} cm`);
    return { ...score, room, scanner };
  });
  const sum = (key) => all.reduce((t, one) => t + one[key], 0), sizes = all.flatMap((one) => one.sizes);
  return { all, found: sum('found'), of: sum('of'), wrong: sum('wrong'), whole: all.filter((one) => one.found === one.of).length, sizes, arm: middle(all.map((one) => one.arm)) };
}

console.log(`${ROOMS} messy rooms, a sweep of 20 seconds`);
const rooms = several(ROOMS, 5001, { seconds: 20 });
check(`found ${rooms.found} of ${rooms.of} walls, floors and ceilings`, rooms.found > 0.93 * rooms.of, 'over 93%');
check(`and ${rooms.wrong} that aren't there`, rooms.wrong < 0.03 * rooms.of, 'under 3%');
check(`all six sides in ${rooms.whole} of ${ROOMS} rooms`, rooms.whole > 0.72 * ROOMS, 'over 72%');
check(`sure of ${rooms.sizes.length} of ${3 * ROOMS} lengths, typically ${(middle(rooms.sizes) * 100).toFixed(1)} cm off`, rooms.sizes.length > 2 * ROOMS && middle(rooms.sizes) < 0.01, 'sure of most, within 1 cm');
const far = rooms.sizes.filter((off) => off > 0.1).length;
check(`${far} of those more than 10 cm off`, far <= 0.05 * rooms.sizes.length, 'at most 5%');
check(`the arm's length: typically ${(rooms.arm * 100).toFixed(1)} cm off`, rooms.arm < 0.035, 'under 3.5 cm');

console.log('\na quick sweep, 14 seconds');
const quick = several(ROOMS / 2, 5201, { seconds: 14 });
check(`found ${quick.found} of ${quick.of}`, quick.found > 0.9 * quick.of, 'over 90%');

console.log('\nrooms with one side open');
const open = several(ROOMS / 2, 5301, { seconds: 20, open: 1 });
check(`found ${open.found} of ${open.of} that are there`, open.found > 0.9 * open.of, 'over 90%');
check(`and a wall that isn't in ${open.wrong} of ${ROOMS / 2} rooms`, open.wrong < 0.4 * ROOMS, 'under 80%');

console.log('\nthe report');
const again = rooms.all.slice(0, 10).map(({ room, scanner }) => ({ text: pack(scanner), before: judge(room, scanner.room()), after: judge(room, rescan(`some lines\nabove\n${pack(scanner)}`).room()) }));
const before = again.reduce((t, one) => t + one.before.found, 0), after = again.reduce((t, one) => t + one.after.found, 0);
check(`from the text alone it finds ${after} sides, and with everything ${before}`, after >= before - 3, 'at most 3 fewer');
check(`${Math.max(...again.map((one) => one.text.length))} characters at most`, again.every((one) => one.text.length < 8000), 'under 8000, so that it can be pasted');

console.log('\nnothing to see');
const heard = (found) => (found?.sides ?? []).filter((side) => side?.sure > 0).length;
const held = scan(1, { seconds: 20 }).scanner, resting = new Scanner({ cell: held.cell });
for (const { v } of held.pings.slice(0, 1)) for (let i = 0; i < 110; i++) resting.add([1, 0, 0], v.map((x) => 10 ** x));
check(`a phone that's held still: ${heard(resting.room())} walls`, heard(resting.room()) === 0, 'none');
const r = rng(5), noise = Array.from({ length: 20 }, () => {
  const scanner = new Scanner({ cell: held.cell });
  for (const { u, v } of held.pings) scanner.add(u, v.map(() => Math.sqrt(-Math.log(1 - 0.999 * r()))));
  return scanner.room();
});
check(`a phone that hears only noise: a room in ${noise.filter(Boolean).length} of ${noise.length} scans`, !noise.some(Boolean), 'none');
const few = new Scanner({ cell: held.cell });
for (const { u, v } of held.pings.slice(0, 20)) few.add(u, v.map((x) => 10 ** x));
check(`after 20 pings: ${few.room() ? 'a room already' : 'nothing yet'}`, !few.room(), 'nothing yet');

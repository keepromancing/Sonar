// How long one ping takes to work out, next to the time until the next one. Then the same with the
// JavaScript compiler off, as hardened phone browsers have it.
//   node --jitless tests/logic/speed.mjs   only with the compiler off
import { spawnSync } from 'node:child_process';
import { S, stream, scene } from '../support/rig.mjs';
import { check } from '../support/check.mjs';
import '../../app/scan.js';

const compiled = !process.execArgv.includes('--jitless');
const most = compiled ? 0.1 : 0.2; // of the time it has. This computer is faster than a phone
console.log(compiled ? 'as usual' : 'compiler off');

for (const [band, period] of [['chirp', 8192], ['quiet', 8192], ['chirp', 16384]]) {
  for (const mode of ['measure', 'motion']) {
    const x = stream({ band, P: period, pathsAt: scene(5).at, noise: 0.002, pings: 24, seed: 5 });
    const framer = new S.Framer(new S.Engine({ band, period, mode, maxRange: 6.1 }));
    const times = [];
    for (let i = 0; i < x.length; i += 1024) {
      let pinged = false;
      const t = performance.now();
      framer.push(x.subarray(i, i + 1024), () => { pinged = true; });
      if (pinged) times.push(performance.now() - t);
    }
    const typical = times.sort((a, b) => a - b)[times.length >> 1], has = period / 48;
    check(`${band}, ${mode}: ${typical.toFixed(1)} ms of the ${has.toFixed(0)} ms it has`, typical < most * has, `under ${(most * has).toFixed(0)} ms`);
  }
}

// The 3D scanner has every ping's votes to count on top of that, and now and then the whole room
{
  const engine = new S.Engine({ band: 'chirp', period: 8192, mode: 'scan', maxRange: 6, viewRange: 7.9 }), framer = new S.Framer(engine);
  const scanner = new globalThis.Scan.Scanner({ cell: engine.cell });
  const x = stream({ band: 'chirp', P: 8192, pathsAt: scene(5).at, noise: 0.002, pings: 120, seed: 5 }), times = [];
  let pinged = 0;
  for (let i = 0; i < x.length; i += 1024) {
    const t = performance.now(), before = pinged;
    framer.push(x.subarray(i, i + 1024), () => { const a = ++pinged * 0.06, b = 0.9 * Math.sin(a * 3.5); scanner.add([Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)], engine.amp); });
    if (pinged > before) times.push(performance.now() - t);
  }
  const typical = times.sort((a, b) => a - b)[times.length >> 1], has = 8192 / 48, start = performance.now();
  scanner.room();
  const room = performance.now() - start;
  check(`3D scan, a ping: ${typical.toFixed(1)} ms of the ${has.toFixed(0)} ms it has`, typical < most * has, `under ${(most * has).toFixed(0)} ms`);
  check(`3D scan, the room from ${pinged} pings: ${room.toFixed(0)} ms`, room < (compiled ? 200 : 1000), `under ${compiled ? 200 : 1000} ms`);
}

if (compiled) process.exitCode = spawnSync(process.execPath, ['--jitless', import.meta.filename], { stdio: ['ignore', 'inherit', 'ignore'] }).status;

// How long one ping takes to work out, next to the time until the next one. Then the same with the
// JavaScript compiler off, as hardened phone browsers have it.
//   node --jitless tests/logic/speed.mjs   only with the compiler off
import { spawnSync } from 'node:child_process';
import { S, stream, scene } from '../support/rig.mjs';
import { check } from '../support/check.mjs';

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

if (compiled) process.exitCode = spawnSync(process.execPath, ['--jitless', import.meta.filename], { stdio: ['ignore', 'inherit', 'ignore'] }).status;

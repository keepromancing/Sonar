// How long one ping takes to work out, next to the time until the next one.
// Run it with "node --jitless" too: hardened phone browsers have their compiler off.
import { S, stream, scene } from '../support/rig.mjs';

for (const [band, period] of [['chirp', 8192], ['quiet', 8192], ['chirp', 16384]]) {
  for (const mode of ['measure', 'motion']) {
    const x = stream({ band, P: period, pathsAt: scene(5).at, noise: 0.002, pings: 24, seed: 5 });
    const framer = new S.Framer(new S.Engine({ band, period, mode, maxRange: 6.1 }));
    let pings = 0, spent = 0;
    for (let i = 0; i < x.length; i += 1024) {
      const t = performance.now();
      framer.push(x.subarray(i, i + 1024), () => pings++);
      spent += performance.now() - t;
    }
    console.log(`${band}, ${mode}: ${(spent / pings).toFixed(1)} ms of the ${(period / 48).toFixed(0)} ms it has`);
  }
}

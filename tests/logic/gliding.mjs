// A wall that really glides. Movement shifts the pitch of an echo, as with a passing siren, and a
// long chirp takes that shift for distance. How far off is the reading while something moves?
import { S, rng } from '../support/rig.mjs';
import { check } from '../support/check.mjs';

const FS = 48000, PERIOD = 8192, SPEED = 1; // metres per second, a slow walk
const c = S.soundSpeed(20);

// At most this many centimetres. In Quiet it's a known weak spot, and shouldn't get worse.
for (const [band, most] of [['chirp', 3], ['quiet', 26]]) {
  const b = S.BANDS[band];
  for (const [way, v] of [['coming closer', -SPEED], ['leaving', SPEED]]) {
    const r = rng(1);
    const engine = new S.Engine({ band, maxRange: 6, gap: 0 });
    const off = [];
    for (let k = 0; k < 14; k++) {
      const start = 2.5 + v * k * PERIOD / FS; // where the wall is when this chirp leaves
      const block = new Float32Array(PERIOD);
      for (let n = 0; n < PERIOD; n++) {
        const t = (n - 300) / FS;
        // What arrives now left `trip` seconds ago, and met the wall halfway through that.
        const trip = 2 * (start + v * t) / (c + v);
        block[n] = 0.3 * S.chirpAt(t, b) + 0.004 * S.chirpAt(t - trip, b) + (r() - 0.5) * 1e-5;
      }
      const echo = engine.process(block).echoes?.[0];
      const halfway = start + v * (2 * start / c + b.dur) / 2; // where it was in the middle of the echo
      if (k > 6 && echo) off.push(echo.r - halfway);
    }
    const mean = off.reduce((sum, d) => sum + d, 0) / off.length;
    check(`${band}, ${way} at ${SPEED} m/s: reads ${Math.abs(mean * 100).toFixed(1)} cm (${Math.abs(mean / 0.0254).toFixed(1)} in) too ${mean < 0 ? 'near' : 'far'}`, off.length > 4 && Math.abs(mean * 100) < most, `under ${most} cm`);
  }
}

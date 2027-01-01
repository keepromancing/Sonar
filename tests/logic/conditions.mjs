// Hard conditions, one at a time. Each line says what's true and what the engine made of it.
import { S, stream, wall, blob, run, scene } from '../support/rig.mjs';
import { check } from '../support/check.mjs';

const c = S.soundSpeed(20);
const m = (v) => (Number.isFinite(v) ? v.toFixed(3) : 'none');
const near = (v, wanted, slack) => Math.abs(v - wanted) < slack; // never true for nothing at all
const fixed = (seed, r) => scene(seed, { near: r, far: r + 0.0001 });

console.log('1. Background noise, wall at 2.00 m (the mic tops out at 1)');
for (const [band, direct, bearable] of [['chirp', 0.35, 0.03], ['quiet', 0.08, 0.01]]) {
  for (const noise of [0.001, 0.01, 0.03, 0.06]) {
    const { all } = run(stream({ band, pathsAt: fixed(5, 2).at, noise, pings: 30, seed: 5, direct }), { band, maxRange: 3.1 });
    const read = all.slice(-15).filter((o) => near(o.primary?.show, 2, 0.05)).length;
    const finding = `${band}, noise ${noise}: read on ${read} of 15 pings`;
    if (noise <= bearable) check(finding, read >= 13, '13 or more');
    else console.log(`     ${finding}, which is fine: that's too loud for it`);
  }
}

console.log('2. Speaker muted, so only noise reaches the mic');
{
  const { all } = run(stream({ pathsAt: () => [], noise: 0.01, pings: 30, direct: 0 }), {});
  const heard = all.filter((o) => o.heard).length;
  check(`thought it heard a chirp on ${heard} of ${all.length} pings`, heard === 0, 'none');
}

console.log('3. Speaker and mic clocks drift apart, wall at 1.50 m');
for (const [drift, most] of [[50e-6, 0], [-200e-6, 0], [1000e-6, 10]]) {
  const { all } = run(stream({ pathsAt: fixed(8, 1.5).at, noise: 0.002, pings: 50, seed: 8, drift }), {});
  const read = all.at(-1).primary?.show, skipped = all.filter((o) => o.skipped).length;
  check(`${Math.round(drift * 1e6)} parts per million: read ${m(read)}, skipped ${skipped} pings`, near(read, 1.5, 0.015) && skipped <= most, `within 1.5 cm, and at most ${most} skipped`);
}

console.log('4. 777 samples go missing at ping 18, wall at 1.50 m');
{
  const { all } = run(stream({ pathsAt: fixed(8, 1.5).at, noise: 0.002, pings: 40, seed: 8, drop: { at: 8192 * 18 + 100, n: 777 } }), {});
  const around = all.slice(15, 24);
  check(around.map((o) => (o.skipped ? 'skip' : o.heard ? m(o.primary?.show) : 'deaf')).join(' '),
    around.filter((o) => o.skipped).length <= 1 && around.every((o) => o.skipped || near(o.primary?.show, 1.5, 0.01)), 'one skip at most, and right everywhere else');
}

console.log('5. Walking at a wall at 0.8 m/s from 3.0 m, stopping at 0.6 m');
for (const band of ['chirp', 'quiet']) {
  const dt = 8192 / 48000;
  const pos = (k) => Math.max(0.6, 3.0 - 0.8 * dt * Math.max(0, k - 6));
  const at = (k) => [wall(pos(k), c), blob(0.4 + 0.004 * Math.sin(k), c, 0.2), wall(1.1 + 0.01 * Math.sin(k * 1.3), c, 0.2), wall(1.4 + 0.01 * Math.cos(k * 1.7), c, 0.2)];
  const { all } = run(stream({ band, pathsAt: at, noise: 0.002, pings: 40, seed: 12 }), { band, maxRange: 3.1 });
  const off = all.map((o, k) => (o.primary ? Math.abs(o.primary.show - pos(k)) : NaN)).slice(6);
  const close = off.filter((v) => v < 0.1).length;
  check(`${band}: within 10 cm on ${close} of ${off.length} pings, ${m(off.at(-1))} m off at the end`, close >= off.length - 2 && off.at(-1) < 0.02, 'all but two, and 2 cm at the end');
}

console.log("6. Learning the phone's own ring while it's moved about, then a wall at 0.22 m");
for (const seed of [51, 9, 21, 7]) {
  const at = (k) => (k < 60
    ? [wall(1.2 + 0.5 * Math.sin(k * 0.5), c), wall(2 + 0.4 * Math.sin(k * 0.37 + 1), c, 0.5), blob(0.5 + 0.1 * Math.sin(k * 0.8), c, 0.2)]
    : [wall(0.22, c), wall(2, c, 0.3)]);
  const { all } = run(stream({ pathsAt: at, noise: 0.002, pings: 90, seed }), { maxRange: 1.6 });
  const falseOnes = (o) => (o.tracks || []).filter((t) => t.r < 0.3).length;
  const read = all.at(-1).primary?.show;
  check(`phone ${seed}: false echoes up close ${falseOnes(all[12])} before, ${falseOnes(all[58])} after; then read ${m(read)}`, falseOnes(all[58]) === 0 && near(read, 0.22, 0.03), 'none after, and within 3 cm');
}

console.log("7. Held still with something real at 0.20 m for 20 s, which mustn't be learned away");
{
  const { all, e } = run(stream({ pathsAt: () => [wall(0.20, c, 0.5), wall(1.3, c, 0.3)], noise: 0.002, pings: 118, seed: 30 }), { maxRange: 1.6 });
  const learned = e.ring?.n || 0, sees = all.at(-1).tracks.some((t) => near(t.r, 0.2, 0.02));
  check(`learned from ${learned} pings, still sees it: ${sees}`, learned === 0 && sees, 'none, and true');
}

console.log('8. A 44.1 kHz phone, wall at 1.80 m');
for (const band of ['chirp', 'quiet']) {
  const { all } = run(stream({ fs: 44100, band, pathsAt: fixed(8, 1.8).at, noise: 0.002, pings: 30, seed: 8 }), { fs: 44100, band });
  const read = all.at(-1).primary?.show;
  check(`${band}: read ${m(read)}`, near(read, 1.8, 0.01), 'within 1 cm');
}

console.log('9. The 20 ft setting with its slower pings, wall at 5.50 m');
{
  const { all } = run(stream({ P: 16384, pathsAt: fixed(9, 5.5).at, noise: 0.002, pings: 16, seed: 9 }), { period: 16384, maxRange: 6.1 });
  const read = all.at(-1).primary?.show;
  check(`read ${m(read)}`, near(read, 5.5, 0.01), 'within 1 cm');
}

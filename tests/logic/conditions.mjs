// Hard conditions, one at a time. Each line says what's true and what the engine made of it.
import { S, stream, wall, blob, run, rng, scene } from '../support/rig.mjs';

const c = S.soundSpeed(20);
const m = (v) => (Number.isFinite(v) ? v.toFixed(3) : 'none');
const fixed = (seed, r) => scene(seed, { near: r, far: r + 0.0001 });

console.log('1. Background noise, wall at 2.00 m (the mic tops out at 1)');
for (const band of ['chirp', 'quiet']) {
  for (const noise of [0.001, 0.01, 0.03, 0.06]) {
    const direct = band === 'quiet' ? 0.08 : 0.35;
    const { all } = run(stream({ band, pathsAt: fixed(5, 2).at, noise, pings: 30, seed: 5, direct }), { band, maxRange: 3.1 });
    const last = all.slice(-15);
    const listed = last.filter((o) => o.tracks?.some((t) => Math.abs(t.r - 2) < 0.05)).length;
    const read = last.filter((o) => o.primary && Math.abs(o.primary.show - 2) < 0.05).length;
    console.log(`   ${band}, noise ${noise}: wall in the list on ${listed} of 15 pings, read out on ${read}`);
  }
}

console.log('2. Speaker muted, so only noise reaches the mic');
{
  const { all } = run(stream({ pathsAt: () => [], noise: 0.01, pings: 30, direct: 0 }), {});
  console.log(`   thought it heard a chirp on ${all.filter((o) => o.heard).length} of ${all.length} pings`);
}

console.log('3. Speaker and mic clocks drift apart, wall at 1.50 m');
for (const drift of [50e-6, -200e-6, 1000e-6]) {
  const { all } = run(stream({ pathsAt: fixed(8, 1.5).at, noise: 0.002, pings: 50, seed: 8, drift }), {});
  console.log(`   ${Math.round(drift * 1e6)} parts per million: read ${m(all.at(-1).primary?.show)}, skipped ${all.filter((o) => o.skipped).length} pings`);
}

console.log('4. 777 samples go missing at ping 18, wall at 1.50 m');
{
  const { all } = run(stream({ pathsAt: fixed(8, 1.5).at, noise: 0.002, pings: 40, seed: 8, drop: { at: 8192 * 18 + 100, n: 777 } }), {});
  console.log(`   ${all.slice(15, 24).map((o) => (o.skipped ? 'skip' : o.heard ? m(o.primary?.show) : 'deaf')).join(' ')}`);
}

console.log('5. Walking at a wall at 0.8 m/s from 3.0 m, stopping at 0.6 m');
for (const band of ['chirp', 'quiet']) {
  const dt = 8192 / 48000;
  const pos = (k) => Math.max(0.6, 3.0 - 0.8 * dt * Math.max(0, k - 6));
  const at = (k) => [wall(pos(k), c), blob(0.4 + 0.004 * Math.sin(k), c, 0.2), wall(1.1 + 0.01 * Math.sin(k * 1.3), c, 0.2), wall(1.4 + 0.01 * Math.cos(k * 1.7), c, 0.2)];
  const { all } = run(stream({ band, pathsAt: at, noise: 0.002, pings: 40, seed: 12 }), { band, maxRange: 3.1 });
  const off = all.map((o, k) => (o.primary ? Math.abs(o.primary.show - pos(k)) : NaN)).slice(6);
  console.log(`   ${band}: within 10 cm on ${off.filter((v) => v < 0.1).length} of ${off.length} pings, ${m(off.at(-1))} m off at the end`);
}

console.log("6. Learning the phone's own ring while it's moved about, then a wall at 0.22 m");
for (const seed of [51, 9, 21, 7]) {
  const at = (k) => (k < 60
    ? [wall(1.2 + 0.5 * Math.sin(k * 0.5), c), wall(2 + 0.4 * Math.sin(k * 0.37 + 1), c, 0.5), blob(0.5 + 0.1 * Math.sin(k * 0.8), c, 0.2)]
    : [wall(0.22, c), wall(2, c, 0.3)]);
  const { all } = run(stream({ pathsAt: at, noise: 0.002, pings: 90, seed }), { maxRange: 1.6 });
  const near = (o) => (o.tracks || []).filter((t) => t.r < 0.3).length;
  console.log(`   phone ${seed}: false echoes up close ${near(all[12])} before, ${near(all[58])} after; then read ${m(all.at(-1).primary?.show)}`);
}

console.log("7. Held still with something real at 0.20 m for 20 s, which mustn't be learned away");
{
  const { all, e } = run(stream({ pathsAt: () => [wall(0.20, c, 0.5), wall(1.3, c, 0.3)], noise: 0.002, pings: 118, seed: 30 }), { maxRange: 1.6 });
  console.log(`   learned from ${e.ring?.n || 0} pings, still sees it: ${all.at(-1).tracks.some((t) => Math.abs(t.r - 0.2) < 0.02)}`);
}

console.log('8. A 44.1 kHz phone, wall at 1.80 m');
for (const band of ['chirp', 'quiet']) {
  const { all } = run(stream({ fs: 44100, band, pathsAt: fixed(8, 1.8).at, noise: 0.002, pings: 30, seed: 8 }), { fs: 44100, band });
  console.log(`   ${band}: read ${m(all.at(-1).primary?.show)}`);
}

console.log('9. The 20 ft setting with its slower pings, wall at 5.50 m');
{
  const { all } = run(stream({ P: 16384, pathsAt: fixed(9, 5.5).at, noise: 0.002, pings: 16, seed: 9 }), { period: 16384, maxRange: 6.1 });
  console.log(`   read ${m(all.at(-1).primary?.show)}`);
}

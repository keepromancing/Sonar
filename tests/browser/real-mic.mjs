// The browser's real way to a microphone. Chrome can play a recording as if it came from one,
// so this records the app's own chirp in a pretend room and lets Chrome play that.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { stream, wall, blob } from '../support/rig.mjs';
import { open, feet } from '../support/open.mjs';
import { check } from '../support/check.mjs';

const RATE = 44100, PERIOD = 8192, PINGS = 90, WALL = 1.72;
const c = 343.8; // metres a second at 21 °C, which is what the page starts with
const sound = stream({
  fs: RATE, P: PERIOD, pings: PINGS, offset: 2000.3, noise: 0.0015, seed: 14,
  pathsAt: () => [wall(WALL, c), blob(0.45, c, 0.2), wall(1.1, c, 0.2), wall(2.5, c, 0.2)],
}).subarray(PERIOD * 2, PERIOD * (PINGS - 2)); // whole pings only, so that it can loop

const wav = Buffer.alloc(44 + sound.length * 2);
wav.write('RIFF', 0);
wav.writeUInt32LE(36 + sound.length * 2, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20); // plain samples
wav.writeUInt16LE(1, 22); // one channel
wav.writeUInt32LE(RATE, 24);
wav.writeUInt32LE(RATE * 2, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(sound.length * 2, 40);
sound.forEach((v, i) => wav.writeInt16LE(Math.round(v * 32767), 44 + i * 2));
const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sonar-')), 'room.wav');
fs.writeFileSync(file, wav);

const { page, see, close } = await open({
  room: false,
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${file}`],
});
await page.click('#go');
await see(`wall at ${feet(WALL)}`, { reading: WALL }, { patience: 12 });
await page.evaluate(() => document.getElementById('report').click());
const line = (await page.textContent('#report-text')).split('\n').find((l) => l.startsWith('audio'));
check(line, / via worklet, .* echo cancel false, noise suppress false, auto gain false$/.test(line), 'the worklet, and sound that nothing was done to');
await close();

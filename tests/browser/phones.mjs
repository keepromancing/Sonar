// The whole app the way a phone runs it: 48 kHz sound, then also with the JavaScript
// compiler off and the processor slowed down, like an older phone with a hardened browser.
import { open, feet } from '../support/open.mjs';
import { check } from '../support/check.mjs';

const at48 = '{ const A = window.AudioContext; window.AudioContext = class extends A { constructor(o) { super({ ...o, sampleRate: 48000 }); } }; }';

for (const [name, args, slow] of [['48 kHz', [], 1], ['48 kHz, compiler off, processor 4 times slower', ['--js-flags=--jitless'], 4]]) {
  console.log(name);
  const { page, see, wait, close } = await open({ before: at48, args });
  await wait(1.5);
  const tools = await page.context().newCDPSession(page);
  await tools.send('Emulation.setCPUThrottlingRate', { rate: slow });
  await page.click('#go');
  await see(`wall at ${feet(1.5)}`, { reading: 1.5 }, { patience: 12 });
  await page.evaluate(() => window.__room.wall.to(2.2, 1));
  await see(`wall at ${feet(2.2)}`, { reading: 2.2 }, { patience: 12 });
  await page.check('#band-quiet', { force: true });
  await see('the same in Quiet', { reading: 2.2 }, { patience: 12 });
  await wait(3);
  await page.evaluate(() => document.getElementById('report').click());
  const line = (await page.textContent('#report-text')).split('\n').find((l) => l.startsWith('pings'));
  const [, pings, heard, skipped, lag] = line.match(/^pings (\d+), heard (\d+), skipped (\d+),.* lag ([\d.]+) s$/).map(Number);
  check(line, heard >= 0.95 * pings && skipped <= 3 && lag < 0.5, 'nearly all heard, 3 skipped at most, and lag under 0.5 s');
  await close();
}

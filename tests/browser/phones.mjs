// The whole app the way a phone runs it: 48 kHz sound, then also with the JavaScript
// compiler off and the processor slowed down, like an older phone with a hardened browser.
import { open, feet } from '../support/open.mjs';

const at48 = '{ const A = window.AudioContext; window.AudioContext = class extends A { constructor(o) { super({ ...o, sampleRate: 48000 }); } }; }';

for (const [name, args, slow] of [['48 kHz', [], 1], ['48 kHz, compiler off, processor 4 times slower', ['--js-flags=--jitless'], 4]]) {
  console.log(name);
  const { page, read, wait, errors, close } = await open({ before: at48, args });
  await wait(1.5);
  const tools = await page.context().newCDPSession(page);
  await tools.send('Emulation.setCPUThrottlingRate', { rate: slow });
  await page.click('#go');
  await wait(5.5);
  console.log(`   wall at ${feet(1.5)}: reads ${(await read()).reading}`);
  await page.evaluate(() => window.__room.wall.to(2.2, 1));
  await wait(4);
  console.log(`   wall at ${feet(2.2)}: reads ${(await read()).reading}`);
  await page.check('#band-quiet', { force: true });
  await wait(5);
  console.log(`   the same in Quiet: reads ${(await read()).reading}`);
  await page.evaluate(() => document.getElementById('report').click());
  console.log(`   ${(await page.textContent('#report-text')).split('\n').find((line) => line.startsWith('pings'))}`);
  if (errors.length) console.log(`   Page errors: ${errors.join('; ')}`);
  await close();
}

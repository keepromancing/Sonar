// Every mode, and everything that can go wrong, as somebody would see it.
//   node tests/browser/modes.mjs          all of them
//   node tests/browser/modes.mjs motion   only those with "motion" in their name
import { open, feet } from '../support/open.mjs';
import { check } from '../support/check.mjs';

const only = process.argv[2];
async function part(name, options, steps) {
  if (only && !name.includes(only)) return;
  console.log(`\n${name}`);
  const app = await open(options);
  await app.wait(0.4);
  try { await steps(app, app.page); } catch (error) { check(`stopped by an error: ${error.message.split('\n')[0]}`, false, 'no error'); }
  await app.close(options.fine);
}
// What claude.ai tells a page about the microphone
const claude = (answer) => `window.claude = { use: async (name) => (name === 'permissions' ? { state: () => ${JSON.stringify(answer)} } : null) }`;
const refuse = (page, name) => page.evaluate((n) => { window.__room.refuse = n; }, name);
const volume = (page, v) => page.evaluate((n) => { window.__room.vol.gain.value = n; }, v);
const letGo = async (page) => check('microphone let go', await page.evaluate(() => window.__room.stopped === 1), 'let go once');

const WALL = { state: 'Live', what: 'Nearest strong echo', reading: 1.5 }; // where the pretend room has it

await part('motion', {}, async ({ see }, page) => {
  await page.check('#mode-motion', { force: true });
  await page.click('#go');
  await see('still room', { state: 'Live', what: 'Watching the room', reading: '– –', hint: 'Nothing moving.' }, { hold: 2 });
  await page.evaluate(() => { window.__room.who = window.__room.put(2.1, 0.12); });
  for (const metres of [1.6, 1.2, 0.8]) { // farther away, Chirp loses people now and then
    await page.evaluate((m) => window.__room.who.to(m, 1.3), metres);
    await see(`someone walking in, now close to ${feet(metres)}`, { what: 'Something moving', reading: metres, hint: /^Getting closer/ }, { patience: 3, hold: 0, slack: 0.25 });
  }
  await page.evaluate(() => window.__room.who.to(2.5, 3));
  await see('they stopped far away a while ago', { what: 'Watching the room', hint: 'Nothing moving.' }, { patience: 20, hold: 2 });
});

await part('muted, then the volume comes up', {}, async ({ see }, page) => {
  await page.evaluate(() => { window.__room.volume = 0; });
  await page.click('#go');
  await see('volume off', { state: 'Live', reading: '– –', hint: "Can't hear the chirp. Turn media volume up and Bluetooth off." });
  await volume(page, 1);
  await see(`volume on, wall at ${feet(1.5)}`, { ...WALL, hint: /^Strong echo/ });
});

await part('too loud', {}, async ({ see }, page) => {
  await page.click('#go');
  await see('at first', WALL);
  await volume(page, 9);
  await see('mic overloading', { state: 'Live', hint: 'Too loud for the mic, so it turned itself down.' }, { hold: 0 });
  await see('a little later', { ...WALL, hint: /^Strong echo/ }, { patience: 12 });
});

await part('picking an echo', {}, async ({ see }, page) => {
  const picked = { state: 'Live', what: 'The echo you picked' };
  await page.click('#go');
  await see('left to itself', WALL);
  await page.locator('#picks button', { hasText: '3′ 5″' }).click();
  await see('picked 3′ 5″', { ...picked, reading: 1.05 });
  const chart = await page.locator('#chart').boundingBox();
  await page.mouse.click(chart.x + 250, chart.y + chart.height * (1.5 / 3.048));
  await see('tapped the chart at the wall', { ...picked, reading: 1.5 });
  await page.click('#flip');
  const turned = await page.locator('#chart').boundingBox();
  await page.mouse.click(turned.x + 150, turned.y + turned.height * (1 - 1.05 / 3.048));
  await see('flipped the screen, tapped the chart at 3′ 5″', { ...picked, reading: 1.05 });
  await page.click('#go');
  await see('stopped', { state: 'Stopped', reading: 1.05, button: 'Start sonar' });
  await letGo(page);
});

await part('a close call, a bang, and the report', {}, async ({ see }, page) => {
  await page.click('#go');
  await see('one wall', WALL);
  await page.evaluate(() => { window.__room.put(2.2, 1.1); });
  await see(`two walls about as loud, at ${feet(1.5)} and ${feet(2.2)}`, { ...WALL, hint: /^Close call: 7′ [23]″ is about as loud\.$/ });
  await page.locator('#picks button', { hasText: '7′' }).click();
  await see('picked the farther one', { what: 'The echo you picked', reading: 2.2, hint: /^Strong echo/ });
  // A bang, and Stop while it lasts. 0.4 seconds is enough for one or two spoiled pings, and too short
  // for the sonar to take it for real.
  await page.evaluate(() => new Promise((done) => {
    window.__room.hiss.gain.value = 0.5;
    setTimeout(() => { document.getElementById('go').click(); done(); }, 420);
  }));
  await page.evaluate(() => document.getElementById('report').click());
  const report = await page.textContent('#report-text');
  const said = report.match(/newest last: (.*)/)[1].split(' '), last = said.filter((v) => v !== 'x').at(-1); // x: skipped
  check(`the last thing it heard was a bang: ${said.slice(-3).join(' ')}`, said.at(-1) === 'x', 'an x at the end');
  check(`the report has the last ${said.length} readings, ending in ${last}`, said.length > 10 && said.length <= 40 && /^2\.(19|20|21)$/.test(last), 'up to 40, ending in 2.20');
  check(`and still has echoes: ${report.match(/echoes (.*)/)[1].slice(0, 40)}...`, /echoes .*2\.[12]\d\dm/.test(report), 'one at 2.2 m among them');
});

await part('quiet lines up with chirp', {}, async ({ see }, page) => {
  const choose = (id) => page.check(`#${id}`, { force: true });
  // Three things close to the speaker. Chirp sees past them, and Quiet reads 4 cm short because of them.
  const start = async () => {
    await page.click('#go');
    await see('started', { state: 'Live' }, { hold: 0 });
    await page.evaluate(() => { for (const [metres, loud] of [[0.073, -0.46], [0.105, 0.79], [0.07, 0.67]]) window.__room.near(metres, loud); });
  };
  await choose('units-m');
  await choose('band-quiet');
  await start();
  await see('quiet alone is off, wall at 1.50 m', { reading: 1.46 });
  await choose('band-chirp');
  await see('chirp', { reading: 1.5 });
  await choose('band-quiet');
  await see('quiet after chirp', { reading: 1.5 }, { slack: 0.02 });
  await page.reload();
  await start();
  await see('quiet in a later run, without chirp', { reading: 1.5 }, { slack: 0.02 });
});

await part('no audio worklet', {
  before: "AudioWorklet.prototype.addModule = () => Promise.reject(new Error('blocked'))", fine: /ScriptProcessorNode is deprecated/,
}, async ({ see }, page) => {
  await page.click('#go');
  await see(`the older way in, wall at ${feet(1.5)}`, WALL);
});

await part('inside the Claude app', { before: claude('unavailable') }, ({ see }) => see('on opening', {
  state: 'Demo', what: 'A pretend wall', note: /^The mic isn't available in this view, so this is a pretend room\./, button: 'Copy link',
}));

await part('a phone app that never answers about the mic', {
  before: 'window.claude = { use: () => new Promise(() => {}) }',
  userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 11; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/150.0.0.0 Mobile Safari/537.36',
}, ({ see }) => see('on opening', {
  state: 'Demo', what: 'A pretend wall', note: /^The Claude app can't pass your mic to a page, so this is a pretend room\./, button: 'Copy link',
}));

await part('mic refused', { before: claude('denied') }, async ({ see }, page) => {
  await refuse(page, 'NotAllowedError');
  await page.click('#go');
  await see('said no', { state: 'Demo', note: /^The mic is blocked for this page\./, button: 'Start sonar' });
  await refuse(page, 'NotFoundError');
  await page.click('#go');
  await see('no microphone', { state: 'Demo', note: 'No microphone found on this device.', button: 'Start sonar' });
  await refuse(page, null);
  await page.click('#go');
  await see('allowed after all', { ...WALL, note: '' });
});

await part('allowing the mic reloads the page, as on claude.ai', { before: claude('granted') }, async ({ see }, page) => {
  await refuse(page, 'NotAllowedError');
  await page.evaluate(() => document.getElementById('go').click());
  await page.reload();
  await see('after the reload', { state: 'Demo', note: 'Mic allowed. Tap Start sonar once more.', button: 'Start sonar' });
  await page.click('#go');
  await see('second tap', { ...WALL, note: '' });
});

await part('leaving the page', {}, async ({ see }, page) => {
  await page.click('#go');
  await see('at first', WALL);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await see('switched to another app', { state: 'Stopped', note: /^Stopped when you left the page, so the mic is off\./, button: 'Start sonar' });
  await letGo(page);
});

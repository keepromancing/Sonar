// Every mode, and everything that can go wrong, as somebody would see it.
//   node tests/browser/modes.mjs          all of them
//   node tests/browser/modes.mjs motion   only those with "motion" in their name
import { open, feet } from '../support/open.mjs';

const only = process.argv[2];
async function part(name, options, steps) {
  if (only && !name.includes(only)) return;
  console.log(`\n${name}`);
  const app = await open(options);
  await app.wait(0.4);
  try { await steps(app, app.page); } catch (error) { console.log(`   STOPPED: ${error.message.split('\n')[0]}`); }
  if (app.errors.length) console.log(`   Page errors: ${app.errors.join('; ')}`);
  await app.close();
}
// What claude.ai tells a page about the microphone
const claude = (answer) => `window.claude = { use: async (name) => (name === 'permissions' ? { state: () => ${JSON.stringify(answer)} } : null) }`;
const refuse = (page, name) => page.evaluate((n) => { window.__room.refuse = n; }, name);

await part('motion', {}, async ({ say, wait }, page) => {
  await page.check('#mode-motion', { force: true });
  await page.click('#go');
  await wait(5.5);
  await say('still room');
  await page.evaluate(() => { window.__room.who = window.__room.put(2.4, 0.12); });
  await wait(0.3);
  for (const metres of [1.9, 1.3, 0.9]) {
    await page.evaluate((m) => window.__room.who.to(m, 1.3), metres);
    await wait(1.25);
    await say(`someone walking in, now close to ${feet(metres)}`);
  }
  await page.evaluate(() => window.__room.who.to(2.5, 3));
  await wait(12);
  await say('they stopped far away a while ago');
});

await part('muted, then the volume comes up', {}, async ({ say, wait }, page) => {
  await page.evaluate(() => { window.__room.volume = 0; });
  await page.click('#go');
  await wait(5);
  await say('volume off');
  await page.evaluate(() => { window.__room.vol.gain.value = 1; });
  await wait(5);
  await say(`volume on, wall at ${feet(1.5)}`);
});

await part('too loud', {}, async ({ say, wait }, page) => {
  await page.click('#go');
  await wait(3);
  await page.evaluate(() => { window.__room.vol.gain.value = 9; });
  await wait(2.5);
  await say('mic overloading');
  await wait(5);
  await say('a little later');
});

await part('picking an echo', {}, async ({ say, wait }, page) => {
  await page.click('#go');
  await wait(4.2);
  await say('left to itself');
  await page.locator('#picks button', { hasText: '3′ 5″' }).click();
  await wait(1.2);
  await say('picked 3′ 5″');
  const chart = await page.locator('#chart').boundingBox();
  await page.mouse.click(chart.x + 250, chart.y + chart.height * (1.5 / 3.048));
  await wait(0.9);
  await say('tapped the chart at the wall');
  await page.click('#flip');
  const turned = await page.locator('#chart').boundingBox();
  await page.mouse.click(turned.x + 150, turned.y + turned.height * (1 - 1.05 / 3.048));
  await wait(0.9);
  await say('flipped the screen, tapped the chart at 3′ 5″');
  await page.click('#go');
  await wait(0.5);
  await say('stopped');
  console.log(`   microphone let go: ${await page.evaluate(() => window.__room.stopped === 1)}`);
});

await part('a close call', {}, async ({ say, wait }, page) => {
  await page.click('#go');
  await wait(1);
  await page.evaluate(() => { window.__room.put(2.2, 0.95); });
  await wait(6);
  await say(`two walls about as loud, at ${feet(1.5)} and ${feet(2.2)}`);
  await page.locator('#picks button', { hasText: '7′ 3″' }).click();
  await wait(1);
  await say('picked the farther one');
  await page.click('#go');
  await page.evaluate(() => document.getElementById('report').click());
  console.log(`   ${(await page.textContent('#report-text')).split('\n').find((line) => line.startsWith('big number')).slice(0, 60)}...`);
});

await part('no audio worklet', { before: "AudioWorklet.prototype.addModule = () => Promise.reject(new Error('blocked'))" }, async ({ say, wait }, page) => {
  await page.click('#go');
  await wait(4.5);
  await say(`the older way in, wall at ${feet(1.5)}`);
});

await part('inside the Claude app', { before: claude('unavailable') }, async ({ say }) => say('on opening'));

await part('a phone app that never answers about the mic', {
  before: 'window.claude = { use: () => new Promise(() => {}) }',
  userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 11; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/150.0.0.0 Mobile Safari/537.36',
}, async ({ say }) => say('on opening'));

await part('mic refused', { before: claude('denied') }, async ({ say, wait }, page) => {
  await refuse(page, 'NotAllowedError');
  await page.click('#go');
  await wait(2);
  await say('said no');
  await refuse(page, 'NotFoundError');
  await page.click('#go');
  await wait(0.5);
  await say('no microphone');
  await refuse(page, null);
  await page.click('#go');
  await wait(4.2);
  await say('allowed after all');
});

await part('allowing the mic reloads the page, as on claude.ai', { before: claude('granted') }, async ({ say, wait }, page) => {
  await refuse(page, 'NotAllowedError');
  await page.evaluate(() => document.getElementById('go').click());
  await page.reload();
  await wait(0.7);
  await say('after the reload');
  await page.click('#go');
  await wait(4.2);
  await say('second tap');
});

await part('leaving the page', {}, async ({ say, wait }, page) => {
  await page.click('#go');
  await wait(3);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await wait(0.3);
  await say('switched to another app');
  console.log(`   microphone let go: ${await page.evaluate(() => window.__room.stopped === 1)}`);
});

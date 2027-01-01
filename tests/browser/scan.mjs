// The 3D scanner as somebody would use it: a pretend phone that's swept over a pretend room.
//   node tests/browser/scan.mjs          all of it
//   node tests/browser/scan.mjs whole    only what has "whole" in its name
import { open } from '../support/open.mjs';
import { rescan } from '../support/rescan.mjs';
import { check } from '../support/check.mjs';

const only = process.argv[2];
async function part(name, options, steps) {
  if (only && !name.includes(only)) return;
  console.log(`\n${name}`);
  const app = await open({ at: 'scan.html', ...options });
  try { await steps(app, app.page); } catch (error) { check(`stopped by an error: ${error.message.split('\n')[0]}`, false, 'no error'); }
  await app.close();
}
const SIZE = [4.2, 3.3, 2.45]; // 13′ 9″, 10′ 10″ and 8′ 0″
const swing = (page, options = {}) => page.evaluate((o) => { window.__room.empty = true; window.__room.swing(o); }, { size: SIZE, ...options });
const letGo = async (page) => check('microphone let go', await page.evaluate(() => window.__room.stopped === 1), 'let go once');
const SCANNING = { state: 'Live', what: 'Scanning', button: 'Finish' };

await part('a whole scan', {}, async ({ see }, page) => {
  await swing(page);
  await page.click('#go');
  await see('getting ready', { state: 'Live', what: 'Upside down? Turn the phone around.', reading: /^[1-4]$/ }, { hold: 0 });
  check('the screen is turned around', await page.evaluate(() => document.getElementById('rig').classList.contains('flip')), 'upside down');
  await see('on its way', { ...SCANNING, reading: /^[1-9]\d?%$/, hint: /^Arm straight/ });
  await see('done by itself', { state: 'Mic off', what: 'Your room', reading: /^13′ (9|10)″ ?× ?10′ (9|10|11)″$/, hint: /^8′ [01]″ high\. All six sides answered clearly\.$/, button: 'Scan again' }, { patience: 40 });
  await letGo(page);
  await page.click('#report');
  const report = await page.textContent('#report-text'), size = report.match(/size ([\d.]+) x ([\d.]+) x ([\d.]+) m/)?.slice(1).map(Number).sort((a, b) => b - a) ?? [];
  check(`in the report: ${size.join(' by ')} m`, size.length === 3 && SIZE.every((m, i) => Math.abs(m - size[i]) < 0.02), `${SIZE.join(' by ')}, give or take 2 cm`);
  const again = rescan(report).room().dims.map((d) => d.m).sort((a, b) => b - a);
  check(`and worked out again from it: ${again.map((m) => m.toFixed(3)).join(' by ')} m`, SIZE.every((m, i) => Math.abs(m - again[i]) < 0.03), 'the same, give or take 3 cm');
});

await part('a room with one wall missing', {}, async ({ see }, page) => {
  await swing(page, { gone: ['01'] });
  await page.click('#go');
  await see('three walls', { what: 'Your room', reading: /^10′ (9|10|11)″ ?× ?\?$|^\? ?× ?10′ (9|10|11)″$/, hint: /No clear answer from one wall\./ }, { patience: 45 });
});

await part('no motion sensors', {}, async ({ see }, page) => {
  await page.click('#go');
  await see('it says so, and the demo goes on', { state: 'Demo', note: /^Your browser keeps the motion sensors from this page/, button: 'Start scan' });
  check('the mic was never asked for', await page.evaluate(() => !window.__room.asked), 'not asked');
});

await part('mic refused', {}, async ({ see }, page) => {
  await swing(page);
  await page.evaluate(() => { window.__room.refuse = 'NotAllowedError'; });
  await page.click('#go');
  await see('said no', { state: 'Demo', note: /^The mic is blocked for this page\./, button: 'Start scan' });
});

await part('speaker muted', {}, async ({ see }, page) => {
  await swing(page);
  await page.evaluate(() => { window.__room.volume = 0; });
  await page.click('#go');
  await see('it says so', { ...SCANNING, reading: '0%', hint: "Can't hear the chirp. Turn media volume up and Bluetooth off." }, { patience: 12 });
});

await part('finished too early', {}, async ({ see }, page) => {
  await swing(page);
  await page.click('#go');
  await see('started', SCANNING, { hold: 0 });
  await page.click('#go');
  await see('back to the start', { state: 'Demo', note: /^That was too short/, button: 'Scan again' });
  await letGo(page);
});

await part('leaving the page', {}, async ({ see }, page) => {
  await swing(page);
  await page.click('#go');
  await see('started', SCANNING);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await see('switched to another app', { state: 'Demo', note: /^Stopped when you left the page, so the mic is off\./, button: 'Scan again' });
  await letGo(page);
});

await part('the demo, and the way there and back', { at: '' }, async ({ see }, page) => {
  await page.click('#bar a');
  await see('a pretend room', { state: 'Demo', what: 'A pretend room', reading: /^13′ 1[01]″ ?× ?11′ [01]″$/, hint: /^8′ [01]″ high\./ }, { patience: 25 });
  await page.click('#bar a');
  await see('back on the main page', { state: 'Demo', button: 'Start sonar' });
});

// Pictures of the page at every size that matters, into tests/pictures/NAME-SIZE.png, and a few
// things a program can see: nothing wider than the screen, no tiny words, nothing too small to tap.
//   node tests/look.mjs before     then make the change, then:
//   node tests/look.mjs after
import fs from 'node:fs';
import { open } from './support/open.mjs';
import { check } from './support/check.mjs';

const name = process.argv[2] || 'now';
const folder = new URL('./pictures/', import.meta.url);
fs.mkdirSync(folder, { recursive: true });
const shot = (size) => new URL(`${name}-${size}.png`, folder).pathname;

const SIZES = [
  ['phone', {}],
  ['phone-dark', { scheme: 'dark' }],
  ['small-phone', { width: 320, height: 620 }],
  ['sideways', { width: 780, height: 360, scheme: 'dark' }],
  ['claude-app', { width: 360, height: 600, before: "window.claude = { use: async () => ({ state: () => 'unavailable' }) }" }],
  ['tablet', { width: 720, height: 900 }],
  ['computer', { width: 1180, height: 760, density: 1, phone: false }],
  ['scan-phone', { at: 'scan.html' }],
  ['scan-phone-dark', { at: 'scan.html', scheme: 'dark' }],
  ['scan-small-phone', { at: 'scan.html', width: 320, height: 620 }],
  ['scan-sideways', { at: 'scan.html', width: 780, height: 360, scheme: 'dark' }],
  ['scan-computer', { at: 'scan.html', width: 1180, height: 760, density: 1, phone: false }],
];

for (const [size, options] of SIZES) {
  console.log(size);
  const { page, wait, close } = await open(options);
  await wait(options.at ? 10 : 3); // the scanner's demo takes a while to finish its room
  await page.screenshot({ path: shot(size) });
  await page.screenshot({ path: shot(`${size}-all`), fullPage: true });
  const seen = await page.evaluate(() => {
    const shown = (e) => e.getClientRects().length > 0;
    const words = [...document.querySelectorAll('body *')].filter((e) => !['SCRIPT', 'STYLE'].includes(e.tagName) && shown(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()));
    const targets = [...document.querySelectorAll('button, .seg label, input[type=range], #bar a')].filter(shown);
    return {
      sideways: document.documentElement.scrollWidth - innerWidth,
      tiny: words.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 13).length,
      small: targets.filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.id || e.textContent.trim()),
    };
  });
  check(`${seen.sideways} px wider than the screen`, seen.sideways <= 0, '0');
  check(`${seen.tiny} words smaller than 13 px`, seen.tiny === 0, '0');
  check(`too small to tap: ${seen.small.join(', ') || 'none'}`, !seen.small.length, 'everything at least 44 px tall');
  await close();
}
console.log(`Pictures are in ${folder.pathname}`);

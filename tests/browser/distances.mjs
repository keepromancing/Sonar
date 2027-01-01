// The whole app: press Start, and see whether it reads walls where they are.
import { open, feet } from '../support/open.mjs';

const { page, read, wait, errors, close } = await open();
await page.click('#go');
await wait(4);
const check = async (metres, about = '') => console.log(`   wall at ${feet(metres)}${about}: reads ${(await read()).reading}`);
const wall = async (metres, seconds = 3.2) => { await page.evaluate((m) => window.__room.wall.to(m, 1.2), metres); await wait(seconds); };

console.log('Chirp, 10 ft');
await check(1.5);
for (const metres of [1.0, 2.0, 2.75, 0.5]) { await wall(metres); await check(metres); }

console.log('Quiet, 10 ft');
await page.check('#band-quiet', { force: true });
await wall(1.5, 4.5);
await check(1.5);
await wall(2.2);
await check(2.2);

console.log('Chirp, 20 ft and 5 ft');
await page.check('#band-chirp', { force: true });
await page.check('#range-2', { force: true });
await wall(4.6, 6.5);
await check(4.6);
await page.check('#range-0', { force: true });
await wall(0.8, 4.5);
await check(0.8);
await page.check('#units-m', { force: true });
await wait(1.2);
await check(0.8, ' (0.80 m), set to meters');

console.log(`Page errors: ${errors.length ? errors.join('; ') : 'none'}`);
await close();

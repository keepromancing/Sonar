// The whole app: press Start, and see whether it reads walls where they are.
import { open, feet } from '../support/open.mjs';

const { page, see, close } = await open();
const choose = (id) => page.check(`#${id}`, { force: true });
const walls = async (places, patience) => {
  for (const metres of places) {
    await page.evaluate((m) => window.__room.wall.to(m, 1.2), metres);
    await see(`wall at ${feet(metres)}`, { reading: metres }, { patience });
  }
};

await page.click('#go');
await see('pressed Start', { state: 'Live', button: 'Stop' }, { hold: 0 });
console.log('Chirp, 10 ft');
await walls([1.5, 1.0, 2.0, 2.75, 0.5]);

console.log('Quiet, 10 ft');
await choose('band-quiet');
await walls([1.5, 2.2]);

console.log('Chirp, 20 ft and 5 ft');
await choose('band-chirp');
await choose('range-2');
await walls([4.6], 12); // its pings are half as frequent
await choose('range-0');
await walls([0.8]);
await choose('units-m');
await see('set to meters', { reading: /^0\.(79|80|81) m$/ });
await close();

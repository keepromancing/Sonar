// Opens the page in a real browser, with a pretend room wired to its microphone.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { check } from './check.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const APP = path.join(ROOT, 'app');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript' };
const FONTS = path.join(ROOT, 'node_modules/@fontsource-variable/saira/files');
const ROOM = fs.readFileSync(new URL('./room.js', import.meta.url), 'utf8');

// A small server for app/, because browsers only offer a mic over https or from localhost.
const server = http.createServer((request, response) => {
  const file = path.join(APP, request.url === '/' ? 'index.html' : request.url.split('?')[0]);
  if (!file.startsWith(APP) || !fs.existsSync(file)) { response.writeHead(404); return response.end(); }
  response.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(response);
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
server.unref();
const ADDRESS = `http://localhost:${server.address().port}/`;

// The page asks Google for its lettering. Here the same letters come from npm.
const FACE = (style, file) => `@font-face{font-family:Saira;font-style:${style};font-weight:400 700;font-stretch:50% 125%;src:url(https://fonts.gstatic.com/${file})}`;

// at: another page than the main one. before: code to run in the page before anything else. room: false leaves the real microphone alone.
// What comes back:
//   see(about, want)   waits until the screen shows all of `want`, and passes or fails
//   close()            closes the page, and fails if the page had errors. Takes a pattern for ones that are fine
export async function open({ at = '', width = 390, height = 740, scheme = 'light', density = 2, phone = true, userAgent, args = [], before = '', room = true } = {}) {
  const browser = await chromium.launch({
    args: ['--autoplay-policy=no-user-gesture-required', ...args],
    executablePath: process.env.CHROME || undefined, // a browser that's on this computer already
  });
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: density, colorScheme: scheme, hasTouch: phone, isMobile: phone,
    locale: 'en-US', userAgent, permissions: ['microphone'],
  });
  await context.route('https://fonts.googleapis.com/**', (route) => route.fulfill({
    contentType: 'text/css', body: FACE('normal', 'saira-latin-standard-normal.woff2') + FACE('italic', 'saira-latin-standard-italic.woff2'),
  }));
  await context.route('https://fonts.gstatic.com/**', (route) => route.fulfill({
    contentType: 'font/woff2', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(FONTS, path.basename(route.request().url()))),
  }));

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()); });
  await page.addInitScript(`${before};${room ? ROOM : ''}`);
  await page.goto(ADDRESS + at);

  // What somebody would see on the screen right now
  const read = () => page.evaluate(() => {
    const words = (id) => document.getElementById(id).innerText.replace(/\s+/g, ' ').trim();
    return { state: words('tag-text'), what: words('what'), reading: words('num'), hint: words('hint'), note: words('note'), button: words('go'),
      echoes: [...document.querySelectorAll('#picks button')].map((b) => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')).join(' | ') };
  });
  // want: parts of read(), each a text, a pattern, or for the reading a number of metres. All of it
  // has to stay on the screen for `hold` seconds, and has to get there within `patience` seconds.
  const see = async (about, want, { patience = 8, hold = 1, slack = 0.015 } = {}) => {
    const fits = (seen, wanted) => (typeof wanted === 'number' ? Math.abs(metres(seen) - wanted) <= slack : wanted instanceof RegExp ? wanted.test(seen) : seen === wanted);
    const start = performance.now();
    let screen, since = null, ok = false;
    while (!ok && performance.now() - start < patience * 1000) {
      screen = await read();
      const now = performance.now();
      since = Object.keys(want).every((part) => fits(screen[part], want[part])) ? since ?? now : null;
      ok = since != null && now - since >= hold * 1000;
      if (!ok) await page.waitForTimeout(80);
    }
    const words = Object.values(want).map((wanted) => (typeof wanted === 'number' ? `${feet(wanted)}, give or take ${(slack * 100).toFixed(1)} cm` : wanted instanceof RegExp ? wanted.source : wanted));
    check(`${about}: ${Object.keys(want).map((part) => screen[part] || `no ${part}`).join(', ')}`, ok, words.join(', '));
  };
  const close = async (fine) => {
    const bad = errors.filter((error) => !fine?.test(error));
    check(`page errors: ${bad.join('; ') || 'none'}`, !bad.length, 'none');
    await browser.close();
  };
  return { page, see, close, wait: (seconds) => page.waitForTimeout(seconds * 1000) };
}

export const feet = (metres) => `${Math.floor(metres / 0.3048)} ft ${((metres / 0.3048 % 1) * 12).toFixed(1)} in`;

// The other way around: "4 ft 11½ in", "7½ in" or "1.50 m", as the page writes it. NaN for anything else.
export function metres(reading) {
  const [, m, ft = 0, inches = 0, half] = reading.match(/^(?:([\d.]+) m|(?:(\d+) ft )?(?:(\d+)?(½)? in))$/) ?? [];
  return m ? +m : half || inches || ft ? (ft * 12 + +inches + (half ? 0.5 : 0)) * 0.0254 : NaN;
}

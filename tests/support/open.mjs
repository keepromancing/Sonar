// Opens the page in a real browser, with a pretend room wired to its microphone.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from '@playwright/test';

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

// before: code to run in the page before anything else. room: false leaves the real microphone alone.
export async function open({ width = 390, height = 740, scheme = 'light', density = 2, phone = true, userAgent, args = [], before = '', room = true } = {}) {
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
  await page.goto(ADDRESS);

  // What somebody would see on the screen right now
  const read = () => page.evaluate(() => {
    const words = (id) => document.getElementById(id).innerText.replace(/\s+/g, ' ').trim();
    return { state: words('tag-text'), what: words('what'), reading: words('num'), hint: words('hint'), note: words('note'), button: words('go'),
      echoes: [...document.querySelectorAll('#picks button')].map((b) => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')).join(' | ') };
  });
  const say = async (about) => {
    const { state, what, reading, hint, note, button } = await read();
    console.log(`   ${about}\n      ${state}: ${what}, ${reading}. ${hint}${note ? `\n      Note: ${note}` : ''}\n      Button: ${button}`);
  };
  return { page, errors, read, say, wait: (seconds) => page.waitForTimeout(seconds * 1000), close: () => browser.close() };
}

export const feet = (metres) => `${Math.floor(metres / 0.3048)} ft ${((metres / 0.3048 % 1) * 12).toFixed(1)} in`;

// Runs all tests in a folder, one after another, and says at the end which ones failed.
//   node tests/run.mjs logic
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const folder = path.join(import.meta.dirname, process.argv[2]);
const failed = [];
for (const file of fs.readdirSync(folder).filter((name) => name.endsWith('.mjs')).sort()) {
  console.log(`\n${file}`);
  if (spawnSync(process.execPath, [path.join(folder, file)], { stdio: 'inherit' }).status !== 0) failed.push(file);
}
console.log(failed.length ? `\nFAILED: ${failed.join(', ')}` : `\nEverything in ${process.argv[2]} passed`);
process.exitCode = failed.length ? 1 : 0;

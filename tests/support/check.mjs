// Makes a test pass or fail. Each finding is printed with a mark in front. After a bad one the test
// goes on, so that one run shows everything that's wrong, and then ends with an error. On GitHub,
// what's wrong also shows at the top of the run's page.
import path from 'node:path';

const test = path.basename(process.argv[1] || 'test');
const wrong = [];
let count = 0;

// finding: what was seen, in words. wanted: what it should have been.
export function check(finding, ok, wanted) {
  count++;
  console.log(`   ${ok ? '✓' : '✗'} ${finding}${ok ? '' : `   <-- wanted: ${wanted}`}`);
  if (!ok) wrong.push(`${finding}. Wanted: ${wanted}`);
}

process.on('exit', (code) => {
  if (!count && !code) wrong.push('Nothing was checked. Is the name right?');
  if (process.env.GITHUB_ACTIONS) for (const line of wrong) console.log(`::error title=${test}::${line.replaceAll('%', '%25').replaceAll('\n', '%0A')}`);
  if (wrong.length) process.exitCode = 1;
  console.log(wrong.length ? `${test}: ${count ? `${wrong.length} of ${count} FAILED` : wrong[0]}` : code ? `${test}: STOPPED by an error` : `${test}: all ${count} passed`);
});

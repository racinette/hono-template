/**
 * Lists what openapi.json breaks, for whoever calls the API, of what it was at a commit:
 * `npm run openapi:breaks -- origin/main`, or a tag of what is released. It fails where it lists anything.
 *
 * It is part of no check: while nobody calls the API, every change of it would be listed. A project that
 * has callers runs it where it decides what is merged, and a break that is meant goes through there.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { breaksOf } from './breaks.js';

const root = path.resolve(import.meta.dirname, '..');
const [base, ...others] = process.argv.slice(2);
if (base === undefined || others.length > 0) {
  process.stderr.write('Usage: npm run openapi:breaks -- <commit>\n');
  process.exit(2);
}
const before = execFileSync('git', ['show', `${base}:./openapi.json`], {
  cwd: root,
  encoding: 'utf8',
});
const breaks = breaksOf(
  JSON.parse(before),
  JSON.parse(readFileSync(path.join(root, 'openapi.json'), 'utf8')),
);
if (breaks.length > 0) {
  process.stderr.write(
    `openapi.json breaks, of what it was at ${base}:\n${breaks.map((each) => `  ${each}\n`).join('')}`,
  );
  process.exitCode = 1;
}

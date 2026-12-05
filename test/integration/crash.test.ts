/** A program that fails where nothing catches it: it says so in its log, and ends as failed. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';

const lib = path.resolve(import.meta.dirname, '../../src/lib/programs');

for (const [what, failing] of [
  [
    'a promise nobody waits for is rejected',
    "void Promise.reject(new Error('lost'));",
  ],
  [
    'something is thrown later',
    "setTimeout(() => { throw new Error('lost'); }, 1);",
  ],
] as const)
  test(`a program ends as failed, with a line of its log, where ${what}`, () => {
    const program = `
      import { crashing } from '${lib}/crashing.ts';
      import { logger } from '${lib}/log.ts';
      crashing(logger('info'));
      ${failing}
      setTimeout(() => {}, 10_000);`;
    const { status, stdout } = spawnSync(
      process.execPath,
      ['--import', 'tsx', '--input-type=module', '--eval', program],
      { encoding: 'utf8', timeout: 20_000 },
    );
    assert.equal(status, 1, stdout);
    const [line] = stdout.trim().split('\n');
    const { level, msg, err } = JSON.parse(line ?? '{}') as {
      level: string;
      msg: string;
      err: { message: string };
    };
    assert.deepEqual(
      [level, msg, err.message],
      ['fatal', 'The program failed, and ends.', 'lost'],
    );
  });

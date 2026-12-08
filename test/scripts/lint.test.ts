/** `scripts/lint.ts`: per-workspace unlock files in a monorepo and bare unlock at the repository root. */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';

const here = path.resolve(import.meta.dirname, '../..');
function nodeModulesOf(from: string): string {
  for (let dir = from; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, 'node_modules');
    if (existsSync(candidate)) return candidate;
    if (path.dirname(dir) === dir)
      throw new Error(`node_modules not found above ${from}.`);
  }
}
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
);

function makeProject(dir: string, name: string): void {
  mkdirSync(path.join(dir, 'espalier'), { recursive: true });
  mkdirSync(path.join(dir, 'scripts'), { recursive: true });
  writeFileSync(
    path.join(dir, 'espalier.config.yaml'),
    `name: ${name}\nroot: espalier\nignoreFiles: []\nlint:\n  jobs: 1\nskip:\n  - AGENTS.md\n  - .git\n`,
  );
  writeFileSync(
    path.join(dir, 'espalier/ESPALIER.mjs'),
    "export const locked = true;\nexport const description = 'test';\n",
  );
  mkdirSync(path.join(dir, 'espalier/scripts'), { recursive: true });
  writeFileSync(
    path.join(dir, 'espalier/scripts/lint.ts.mjs'),
    "export const description = 'lint';\n",
  );
  copyFileSync(
    path.join(here, 'scripts/lint.ts'),
    path.join(dir, 'scripts/lint.ts'),
  );
}

function runLint(dir: string, ...args: string[]) {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ['--import', 'tsx', 'scripts/lint.ts', ...args],
    { cwd: dir, encoding: 'utf8', env: cleanEnv },
  );
  return { status, output: stdout + stderr };
}

function git(dir: string, ...args: string[]): void {
  execFileSync('git', args, { cwd: dir, env: cleanEnv, stdio: 'pipe' });
}

describe('scripts/lint.ts', () => {
  test('isolates unlock files by workspace path in a monorepo', (t) => {
    const repo = mkdtempSync(path.join(tmpdir(), 'lint-mono-'));
    t.after(() => {
      rmSync(repo, { recursive: true, force: true });
    });
    symlinkSync(nodeModulesOf(here), path.join(repo, 'node_modules'));
    const one = path.join(repo, 'services/one');
    const two = path.join(repo, 'services/two');
    makeProject(one, 'one');
    makeProject(two, 'two');
    git(repo, 'init');
    writeFileSync(path.join(repo, '.git/info/exclude'), 'node_modules\n');
    git(repo, 'add', '--all');
    git(
      repo,
      '-c',
      'user.name=test',
      '-c',
      'user.email=test@localhost',
      'commit',
      '--no-gpg-sign',
      '-m',
      'init',
    );

    const okOne = runLint(one);
    assert.equal(okOne.status, 0, okOne.output);
    const okTwo = runLint(two);
    assert.equal(okTwo.status, 0, okTwo.output);

    appendFileSync(path.join(one, 'espalier/ESPALIER.mjs'), '// edit\n');
    appendFileSync(path.join(two, 'espalier/ESPALIER.mjs'), '// edit\n');
    const lockedOne = runLint(one);
    assert.notEqual(lockedOne.status, 0, lockedOne.output);
    const lockedTwo = runLint(two);
    assert.notEqual(lockedTwo.status, 0, lockedTwo.output);

    const unlocked = runLint(one, '--unlock');
    assert.equal(unlocked.status, 0, unlocked.output);
    assert.ok(
      existsSync(path.join(repo, '.git/architecture-unlock-services-one')),
    );
    assert.equal(
      existsSync(path.join(repo, '.git/architecture-unlock')),
      false,
    );
    assert.equal(
      existsSync(path.join(repo, '.git/architecture-unlock-services-two')),
      false,
    );
    // Unlocking services/one permits changes there without unlocking services/two.
    const afterOne = runLint(one);
    assert.equal(afterOne.status, 0, afterOne.output);
    const afterTwo = runLint(two);
    assert.notEqual(afterTwo.status, 0, afterTwo.output);
  });

  test('uses bare architecture-unlock at the repository root', (t) => {
    const repo = mkdtempSync(path.join(tmpdir(), 'lint-root-'));
    t.after(() => {
      rmSync(repo, { recursive: true, force: true });
    });
    symlinkSync(nodeModulesOf(here), path.join(repo, 'node_modules'));
    makeProject(repo, 'root');
    git(repo, 'init');
    writeFileSync(path.join(repo, '.git/info/exclude'), 'node_modules\n');
    git(repo, 'add', '--all');
    git(
      repo,
      '-c',
      'user.name=test',
      '-c',
      'user.email=test@localhost',
      'commit',
      '--no-gpg-sign',
      '-m',
      'init',
    );

    assert.equal(runLint(repo, '--unlock').status, 0);
    assert.ok(existsSync(path.join(repo, '.git/architecture-unlock')));
  });
});

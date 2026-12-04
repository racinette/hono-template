/** `npm run init`, run in copies of the repository: the project it leaves passes every check there is. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import type { TestContext } from 'node:test';

const here = path.resolve(import.meta.dirname, '../..');

type Ran = { readonly status: number | null; readonly output: string };
type Copy = {
  readonly root: string;
  readonly run: (...command: string[]) => Ran;
  readonly passes: (...command: string[]) => string;
};

// Nothing of the repository or the test this is run in, which would reach the ones it starts.
const environment = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !/^(GIT_|NODE_TEST_CONTEXT$)/.test(name),
  ),
);

/** The repository's files in a repository of their own, committed. */
function copied(t: TestContext): Copy {
  const root = mkdtempSync(path.join(tmpdir(), 'init-'));
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
  });
  const run = (...[command = '', ...args]: string[]): Ran => {
    const { status, stdout, stderr } = spawnSync(command, args, {
      cwd: root,
      encoding: 'utf8',
      env: environment,
      maxBuffer: 1 << 27,
    });
    return { status, output: stdout + stderr };
  };
  const passes = (...command: string[]): string => {
    const { status, output } = run(...command);
    assert.equal(status, 0, `${command.join(' ')}\n${output}`);
    return output;
  };
  cpSync(here, root, {
    recursive: true,
    filter: (source) =>
      !['.git', '.env', 'node_modules'].includes(path.relative(here, source)),
  });
  symlinkSync(path.join(here, 'node_modules'), path.join(root, 'node_modules'));
  passes('git', 'init');
  // `node_modules/` is a folder, and here it is a link.
  writeFileSync(path.join(root, '.git/info/exclude'), 'node_modules\n');
  commit({ root, run, passes });
  return { root, run, passes };
}

function commit({ passes }: Copy): void {
  const user = ['-c', 'user.name=init', '-c', 'user.email=init@localhost'];
  passes('git', 'add', '--all');
  passes('git', ...user, 'commit', '--no-gpg-sign', '--message', 'All of it');
}

const INIT = ['npm', 'run', 'init', '--', '--name'] as const;

describe('npm run init', () => {
  test('leaves a project of the name, without the example, that passes every check', (t) => {
    const copy = copied(t);
    const { root, passes, run } = copy;
    passes(...INIT, 'my-project');

    const { name, scripts } = JSON.parse(
      readFileSync(path.join(root, 'package.json'), 'utf8'),
    ) as { name: string; scripts: Record<string, string> };
    assert.equal(name, 'my-project');
    assert.equal(scripts.init, undefined);
    for (const left of [
      'hono-template',
      'film',
      'slug',
      'scripts/init',
      'test:init',
    ]) {
      const { output } = run(
        'git',
        'grep',
        '--untracked',
        '--ignore-case',
        '--files-with-matches',
        left,
        '--',
        // Espalier's own manual for who writes rules.
        ':!espalier/AGENTS.MD',
      );
      assert.equal(output, '', left);
    }

    // The checks of the project, as its commit hook and its workflow run them, before it is committed and after.
    passes('npm', 'run', 'check');
    commit(copy);
    for (const script of (scripts.verify ?? '').split(' && '))
      if (script !== 'npm run db:up') passes(...script.split(' '));
  });

  test('refuses another name than a package and a container may have', (t) => {
    const { run, passes } = copied(t);
    for (const name of ['My-project', 'my_project', '-my', 'my--project', ''])
      assert.match(run(...INIT, name).output, /Usage: npm run init/);
    assert.equal(passes('git', 'status', '--porcelain'), '');
  });

  test('changes nothing where a file is not committed, or is not the template’s any more', (t) => {
    const copy = copied(t);
    const { root, run, passes } = copy;
    const file = path.join(root, 'src/shared/schemas/stored.ts');
    writeFileSync(
      file,
      readFileSync(file, 'utf8').replace('slug(text', 'slug( text'),
    );
    const uncommitted = run(...INIT, 'my-project');
    assert.equal(uncommitted.status, 1);
    assert.match(
      uncommitted.output,
      /Commit or discard these first[^]*stored\.ts/,
    );
    commit(copy);
    const another = run(...INIT, 'my-project');
    assert.equal(another.status, 1);
    assert.match(another.output, /stored\.ts is not the template's any more/);
    assert.equal(passes('git', 'status', '--porcelain'), '');
    assert.ok(existsSync(path.join(root, 'scripts/init.ts')));
  });
});

/** `npm run init`, run in copies of the repository: the project it leaves passes every check there is. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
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
      !['.git', 'node_modules'].includes(path.relative(here, source)) &&
      !/^envs\/[^/]+\.env$/.test(path.relative(here, source)),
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
    assert.equal(scripts['db:types'], undefined);
    assert.equal(existsSync(path.join(root, 'migrations')), false);
    assert.equal(existsSync(path.join(root, 'espalier/migrations')), false);
    assert.equal(
      existsSync(path.join(root, 'src/database/types.gen.ts')),
      false,
    );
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

  test('with --keep-migrations, keeps the goose migration rules and local db:types setup', (t) => {
    const copy = copied(t);
    const { root, passes } = copy;
    passes(...INIT, 'my-project', '--keep-migrations');
    const { scripts } = JSON.parse(
      readFileSync(path.join(root, 'package.json'), 'utf8'),
    ) as { scripts: Record<string, string> };
    assert.equal(scripts['db:types'], 'tsx scripts/db-types.ts');
    assert.ok(existsSync(path.join(root, 'migrations/.gitkeep')));
    assert.ok(existsSync(path.join(root, 'espalier/migrations')));
    assert.ok(existsSync(path.join(root, 'src/database/types.gen.ts')));
    passes('npm', 'run', 'check');
    commit(copy);
    passes('npm', 'run', 'check');
  });

  test('with --workspace, initializes as a scoped npm workspace inside a monorepo', (t) => {
    const mono = mkdtempSync(path.join(tmpdir(), 'init-mono-'));
    t.after(() => {
      rmSync(mono, { recursive: true, force: true });
    });
    const runAt = (cwd: string, ...[command = '', ...args]: string[]): Ran => {
      const { status, stdout, stderr } = spawnSync(command, args, {
        cwd,
        encoding: 'utf8',
        env: environment,
        maxBuffer: 1 << 27,
      });
      return { status, output: stdout + stderr };
    };
    const passesAt = (cwd: string, ...command: string[]): string => {
      const { status, output } = runAt(cwd, ...command);
      assert.equal(status, 0, `${command.join(' ')}\n${output}`);
      return output;
    };
    const service = path.join(mono, 'services/my-api');
    mkdirSync(path.dirname(service), { recursive: true });
    cpSync(here, service, {
      recursive: true,
      filter: (source) =>
        !['.git', 'node_modules'].includes(path.relative(here, source)) &&
        !/^envs\/[^/]+\.env$/.test(path.relative(here, source)),
    });
    writeFileSync(
      path.join(mono, 'package.json'),
      JSON.stringify(
        {
          name: 'monorepo',
          private: true,
          workspaces: ['services/*'],
        },
        null,
        2,
      ),
    );
    symlinkSync(
      path.join(here, 'node_modules'),
      path.join(mono, 'node_modules'),
    );
    passesAt(mono, 'git', 'init');
    writeFileSync(path.join(mono, '.git/info/exclude'), 'node_modules\n');
    const commitMono = () => {
      const user = ['-c', 'user.name=init', '-c', 'user.email=init@localhost'];
      passesAt(mono, 'git', 'add', '--all');
      passesAt(
        mono,
        'git',
        ...user,
        'commit',
        '--no-gpg-sign',
        '--message',
        'All of it',
      );
    };
    commitMono();

    passesAt(service, ...INIT, '@acme/my-api', '--workspace');
    const pkg = JSON.parse(
      readFileSync(path.join(service, 'package.json'), 'utf8'),
    ) as { name: string; scripts: Record<string, string> };
    assert.equal(pkg.name, '@acme/my-api');
    assert.equal(pkg.scripts.hooks, undefined);
    assert.equal(
      pkg.scripts.image,
      'docker build --file docker/Dockerfile --tag acme-my-api ../..',
    );
    for (const dropped of [
      '.githooks',
      '.github',
      'package-lock.json',
      'LICENSE',
      '.nvmrc',
      'migrations',
    ])
      assert.equal(existsSync(path.join(service, dropped)), false, dropped);
    assert.ok(
      existsSync(path.join(mono, '.git/architecture-unlock-services-my-api')),
    );
    assert.equal(
      existsSync(path.join(mono, '.git/architecture-unlock')),
      false,
    );
    assert.match(
      readFileSync(path.join(service, 'docker/Dockerfile'), 'utf8'),
      /RUN npm run build --workspace @acme\/my-api/,
    );

    passesAt(service, 'npm', 'run', 'check');
    commitMono();
    passesAt(service, 'npm', 'run', 'check');
  });

  test('locks the rules, which an endpoint and a client do without, and a person unlocks for one commit', (t) => {
    const copy = copied(t);
    const { root, passes, run } = copy;
    const file = (name: string) => path.join(root, name);
    const refused = (what: RegExp) => {
      const { status, output } = run('npm', 'run', 'lint');
      assert.notEqual(status, 0, output);
      assert.match(output, what);
    };
    passes(...INIT, 'my-project');
    // Without the hook too, what init unlocked is over with the commit.
    commit(copy);

    const endpoint = 'src/routes/api/orders/[order]/GET';
    const declared = file(
      `espalier/${endpoint.replace('[order]', "'[order]'")}/ESPALIER.mjs`,
    );
    mkdirSync(path.dirname(declared), { recursive: true });
    writeFileSync(
      declared,
      "export const instanceOf = '[segment]+';\nexport const description = 'an order';\n",
    );
    passes('npx', 'espalier', 'create', `${endpoint}/`, '--with', 'queries.ts');
    passes(
      'npx',
      'espalier',
      'create',
      `test/unit/${endpoint.slice('src/'.length)}/route.test.ts`,
    );
    passes('npm', 'run', 'routes');
    passes('npm', 'run', 'guidance');
    passes('npx', 'espalier', 'create', 'src/clients/price-list/');
    passes('npm', 'run', 'lint');
    passes('git', 'clean', '-fdq', 'src', 'espalier', 'test');
    passes('git', 'checkout', '--', '.');
    passes('npm', 'run', 'lint');

    const changes = [
      ['espalier/package.json.mjs', '// Another.\n', /locked_module_changed/],
      [
        'espalier/notes.md.mjs',
        "export const description = 'notes';\n",
        /locked_directory_changed/,
      ],
      // An environment is declared, which a person lets.
      [
        'espalier/configs/staging.json.mjs',
        "export const instanceOf = '[environment@kebab].json.mjs';\nexport const description = 'another';\n",
        /locked_directory_changed/,
      ],
      ['analysis/checks.mjs', '// Another.\n', /locked_module_changed/],
      ['src/lib/http/reply.ts', '// Another.\n', /frozen_file_changed/],
      ['src/lib/programs/log.ts', '// Another.\n', /frozen_file_changed/],
      [
        'test/unit/lib/http/server.test.ts',
        '// Another.\n',
        /frozen_file_changed/,
      ],
      ['.githooks/pre-commit', '# Another.\n', /frozen_file_changed/],
      ['scripts/lint.ts', '// Another.\n', /frozen_file_changed/],
      ['eslint.config.js', '// Another.\n', /frozen_file_changed/],
      ['tsconfig.json', '\n', /frozen_file_changed/],
      [
        'espalier.config.yaml',
        '# Another.\n',
        /espalier\.config\.yaml changed, which is locked/,
      ],
      [
        '.espalierignore',
        'src/routes/api/orders\n',
        /\.espalierignore changed, which is locked/,
      ],
      [
        'src/routes/api/espalier.config.yaml',
        'root: rules\n',
        /src\/routes\/api\/espalier\.config\.yaml changed, which is locked/,
      ],
    ] as const;
    for (const [name, text, what] of changes) {
      appendFileSync(file(name), text);
      refused(what);
      passes('git', 'clean', '-fdq', 'src', 'espalier');
      passes('git', 'checkout', '--', '.');
    }

    const rule = 'espalier/package.json.mjs';
    appendFileSync(file(rule), '// Another.\n');
    passes('npm', 'run', 'architecture:unlock');
    passes('npm', 'run', 'lint');
    commit(copy);
    passes('npm', 'run', 'lint');
    appendFileSync(file(rule), '// And another.\n');
    refused(/locked_module_changed/);
  });

  test('refuses another name than a package and a container may have, or --workspace at the repository root', (t) => {
    const { run, passes } = copied(t);
    for (const name of [
      'My-project',
      'my_project',
      '-my',
      'my--project',
      '@Bad/name',
      '@scope/',
      '',
    ])
      assert.match(run(...INIT, name).output, /Usage: npm run init/);
    const atRoot = run(...INIT, 'my-project', '--workspace');
    assert.equal(atRoot.status, 1);
    assert.match(
      atRoot.output,
      /--workspace requires the project to sit in a subfolder/,
    );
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

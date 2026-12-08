/**
 * `espalier lint` against the last commit, or against what `--base` names: what breaks a rule, and what
 * changes something that was locked or frozen there.
 *
 * With `--unlock` it lets the next commit change those, which is a person's to say. It holds for the commit
 * it was said on, so it is over once there is another.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

/**
 * What espalier reads before its rules, and so has none for. Either may take a folder out of them all, the
 * first in any folder, which then has rules of its own.
 */
const CONFIGURATION = [':(glob)**/espalier.config.yaml', '.espalierignore'];

function git(...args: string[]): string {
  const { status, stdout, stderr } = spawnSync('git', args, {
    cwd: root,
    encoding: 'utf8',
  });
  if (status === 0) return stdout.trim();
  process.stderr.write(stderr);
  process.exit(2);
}

const lint = (...args: string[]): number =>
  spawnSync('npx', ['--no-install', 'espalier', 'lint', ...args], {
    cwd: root,
    stdio: 'inherit',
  }).status ?? 2;

/** The files of the configuration that are not as they were at a commit whose espalier is locked. */
function reconfigured(base: string): readonly string[] {
  const rules = git('show', `${base}:./espalier/ESPALIER.mjs`);
  if (!/^export const locked = true;$/m.test(rules)) return [];
  return [
    git('diff', '--name-only', '--relative', base, '--', ...CONFIGURATION),
    git('ls-files', '--others', '--exclude-standard', '--', ...CONFIGURATION),
  ]
    .flatMap((files) => files.split('\n'))
    .filter((file) => file !== '');
}

const [flag, named, ...others] = process.argv.slice(2);
const prefix = git('rev-parse', '--show-prefix');
const own = prefix ? `-${prefix.replace(/\/$/, '').replaceAll('/', '-')}` : '';
const unlock = path.resolve(
  root,
  git('rev-parse', '--git-path', `architecture-unlock${own}`),
);

if (flag === '--unlock' && named === undefined) {
  writeFileSync(unlock, git('rev-parse', 'HEAD'));
  process.stdout.write(
    'The next commit may change what is locked or frozen.\n',
  );
} else if (flag === undefined) {
  const unlocked =
    existsSync(unlock) &&
    readFileSync(unlock, 'utf8') === git('rev-parse', 'HEAD');
  process.exitCode = unlocked ? lint() : against('HEAD');
} else if (flag === '--base' && named !== undefined && others.length === 0)
  process.exitCode = against(named);
else {
  process.stderr.write(
    'Usage: node scripts/lint.ts [--base <commit> | --unlock]\n',
  );
  process.exitCode = 2;
}

function against(base: string): number {
  const status = lint('--base', base);
  const changed = reconfigured(base);
  if (changed.length === 0) return status;
  process.stderr.write(
    `${changed.join(' and ')} changed, which is locked with the espalier. A person lets the next commit change it with npm run architecture:unlock.\n`,
  );
  return status === 0 ? 1 : status;
}

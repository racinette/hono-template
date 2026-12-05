/**
 * The files of `src/` that have no unit test, each with the command that makes it: `npm run untested`. It says
 * what there is to do and is no check, so it never fails: what must have a test, the espalier asks for.
 */
import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

/** Whether a schema has code of its own: a codec or a check. */
const hasCode = (file: string): boolean =>
  /\.(codec|refine|superRefine|check)\(/.test(
    readFileSync(path.join(root, file), 'utf8'),
  );

/** The kinds of file that have no unit test of their own, and why: one added here is decided, not forgotten. */
const WITHOUT: readonly (readonly [
  why: string,
  is: (file: string) => boolean,
])[] = [
  ['are generated', (file) => file.endsWith('.gen.ts')],
  ['declare types alone', (file) => path.basename(file) === 'types.ts'],
  [
    'are run by their endpoint’s route.test.ts',
    (file) => /^src\/routes\/.*\/queries\.ts$/.test(file),
  ],
  [
    'only declare, which zod holds',
    (file) =>
      /^src\/(routes\/.*\/schema|shared\/schemas\/[^/]+|clients\/[^/]+\/schema|config|envs\/[^/]+)\.ts$/.test(
        file,
      ) && !hasCode(file),
  ],
  [
    'ask a service, and are tested in test/integration/',
    (file) =>
      /^src\/(bin\/.*|clients\/[^/]+\/client|lib\/database\/(connect|migrate))\.ts$/.test(
        file,
      ),
  ],
  [
    'are of a program as it starts, logs and ends, and are tested in test/integration/',
    (file) =>
      /^src\/lib\/programs\/(crashing|log|stopping|tracing)\.ts$/.test(file),
  ],
  [
    'only name what the others act on',
    (file) => file === 'src/lib/programs/probes.ts',
  ],
];

const testOf = (file: string): string =>
  `test/unit/${file.slice('src/'.length, -'.ts'.length)}.test.ts`;

const files = globSync('src/**/*.ts', { cwd: root }).sort();
const untested = files.filter(
  (file) =>
    !existsSync(path.join(root, testOf(file))) &&
    !WITHOUT.some(([, is]) => is(file)),
);

const lines = untested.map(
  (file) => `  ${file}\n    npx espalier create '${testOf(file)}'`,
);
const reasons = WITHOUT.map(([why, is]) => {
  const such = files.filter(is).length;
  return `  ${String(such).padStart(3)} ${why}`;
});
process.stdout.write(
  `${
    untested.length === 0
      ? 'Every file of src/ that can have a unit test has one.'
      : `${untested.length} of src/ without a unit test:\n\n${lines.join('\n')}`
  }\n\nLeft out:\n${reasons.join('\n')}\n`,
);

export const description = 'the commands and the dependencies';
export const guidance = `
Every script that checks or tests is part of \`verify\`: what says whether something generated is still what
it is generated from, the structure, the types, ESLint and the tests. What needs no database is in
\`check\`, which the commit hook runs: the unit tests are, as the PostgreSQL they ask
is in their own process, \`@electric-sql/pglite\`, whose version is the one that has the PostgreSQL of \`compose.yaml\`. \`verify\` starts the database first, \`db:up\`, and then runs \`check\`, so it runs on a machine where nothing is started where \`database.config.ts\` has the unit tests on the server too, \`engine: 'postgres'\`. A script that ends in \`:check\` is the one it is named for with \`--check\`, for \`--write\` where it has that, which writes nothing and fails where the committed file is another: its script writes by \`generated()\` of \`scripts/generated.ts\`, which is what does so. A unit test that does not end in a minute is stopped, and fails. \`build\` writes \`dist/\`, the JavaScript of \`src/\` that the image runs; everything else runs \`src/\` itself, by \`tsx\`. \`build:wire\` writes \`dist/wire/\`, what a client imports of the API, by \`scripts/wire.ts\`; a project with clients says so by \`exports\`, as \`"./*": { "types": "./dist/wire/routes/api/*/schema.d.ts", "default": "./dist/wire/routes/api/*/schema.js" }\`. \`lint\` is \`scripts/lint.ts\`. Every version is an exact one, so what is
checked here is what runs elsewhere; the generated \`AGENTS.md\` files depend on that of \`espalier\`.
`;

// What a script runs, the scripts it runs through among them.
const runs = (scripts, name) =>
  (scripts[name] ?? '')
    .split(' && ')
    .filter((command) => command.startsWith('npm run '))
    .map((command) => command.slice('npm run '.length))
    .flatMap((inner) => [inner, ...runs(scripts, inner)]);

const CHECKS = /^(lint|typecheck|test)(:|$)|:check$/;
// These ask the database.
const OF_THE_DATABASE = ['test:integration', 'test:init'];

export async function lint({ read, emit }) {
  const { scripts, imports, dependencies, devDependencies } = JSON.parse(
    await read(),
  );
  const verified = runs(scripts, 'verify');
  const checked = runs(scripts, 'check');
  for (const name of Object.keys(scripts).filter((each) => CHECKS.test(each)))
    if (!verified.includes(name))
      emit({ code: 'unverified', message: `verify does not run ${name}.` });
    else if (!checked.includes(name) && !OF_THE_DATABASE.includes(name))
      emit({
        code: 'unchecked',
        message: `check does not run ${name}, so a commit that breaks it goes through.`,
      });
  for (const [name, command] of Object.entries(scripts)) {
    const [, writes] = /^(.+):check$/.exec(name) ?? [];
    const written = scripts[writes] ?? '';
    const checking = written.includes(' --write')
      ? written.replace(' --write', ' --check')
      : `${written} --check`;
    if (writes !== undefined && command !== checking)
      emit({
        code: 'check-of',
        message: `${name} is what ${writes} runs, with --check, so that it finds stale what ${writes} would write: "${checking}".`,
      });
  }
  for (const name of Object.keys(scripts)) {
    const [, writes] = /^(.+):check$/.exec(name) ?? [];
    const [, script] =
      /^tsx (scripts\/\S+\.ts)$/.exec(scripts[writes] ?? '') ?? [];
    if (
      script !== undefined &&
      !/ from '\.\/generated\.js';$/m.test(await read(script))
    )
      emit({
        code: 'check-by',
        message: `${script} writes its file by generated() of scripts/generated.ts, which is what --check stops from writing and has compare: otherwise ${name} finds nothing.`,
      });
  }
  if (scripts.lint !== 'tsx scripts/lint.ts')
    emit({
      code: 'other-lint',
      message:
        'lint is tsx scripts/lint.ts, which finds changes of what is locked or frozen.',
    });
  if (scripts.build !== 'tsc -p tsconfig.build.json')
    emit({
      code: 'build',
      message:
        'build is tsc -p tsconfig.build.json, which writes dist/, what the image runs.',
    });
  const isBuiltTarget = (target, built) =>
    target === built ||
    (typeof target === 'object' &&
      target !== null &&
      !Array.isArray(target) &&
      target.default === built);
  if (
    !isBuiltTarget(imports?.['#src/*'], './dist/*') &&
    !isBuiltTarget(imports?.['#src/*.js'], './dist/*.js')
  )
    emit({
      code: 'built-imports',
      message:
        'What is built imports by #src/ what is built: "imports": { "#src/*": "./dist/*" } (or conditional with "default": "./dist/*"). tsconfig.json says the same of src/, for what runs that.',
    });
  const versions = Object.entries({ ...dependencies, ...devDependencies });
  for (const [name, version] of versions)
    if (!/^\d+\.\d+\.\d+$/.test(version))
      emit({
        code: 'exact-version',
        message: `The version of ${name} is exact: npm install --save-exact.`,
      });
}

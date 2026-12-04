export const description = 'the commands and the dependencies';
export const guidance = `
Every script that checks or tests is part of \`verify\`: what says whether something generated is still what
it is generated from, the structure, the types, ESLint and the tests. What needs no database is in
\`check\`, which \`verify\` begins with and the commit hook runs. \`lint\` is \`scripts/lint.ts\`. Every version is an exact one, so what is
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
const OF_THE_DATABASE = ['db:types:check', 'test:api', 'test:db', 'test:init'];

export async function lint({ read, emit }) {
  const { scripts, dependencies, devDependencies } = JSON.parse(await read());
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
  if (scripts.lint !== 'node scripts/lint.ts')
    emit({
      code: 'other-lint',
      message:
        'lint is node scripts/lint.ts, which finds changes of what is locked or frozen.',
    });
  const versions = Object.entries({ ...dependencies, ...devDependencies });
  for (const [name, version] of versions)
    if (!/^\d+\.\d+\.\d+$/.test(version))
      emit({
        code: 'exact-version',
        message: `The version of ${name} is exact: npm install --save-exact.`,
      });
}

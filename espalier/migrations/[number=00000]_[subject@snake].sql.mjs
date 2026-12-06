import { createTemplate } from 'espalier';

export const description = 'a migration';
export const guidance = `
The database's next step, as SQL, in the form goose reads: the way up under \`-- +goose Up\`, and under
\`-- +goose Down\` what undoes it, in the order that does. A statement that has a \`;\` inside it, as a function's
body does, is between \`-- +goose StatementBegin\` and \`-- +goose StatementEnd\`. A migration that is committed
has been applied somewhere, so it is never changed: what it got wrong, the next one mends. Run
\`npm run db:types\` after adding one.

Nothing here runs goose, nor any other tool, on a database that is kept: that is the deployment's. The tests
and the types read the way up of each file, \`database.config.ts\`, and \`test/integration/schema.test.ts\` runs
the ways down, so that one that undoes less than its way up made is found. A project of another tool has its
files in that tool's form, and this rule and \`database.config.ts\` changed to it.

A kind of value with a bound or a form of its own is a domain, and every column that holds one is of it.
Each domain has its type in \`src/database/domains.ts\`.

A view is for many tables that make one list, and only where it measures no slower than the query it
replaces; any other read is a query.
`;

export const frozen = true;

export const groups = {
  order: {
    by: [],
    description: 'the order they run in',
    guidance:
      'Their numbers count from 00001, as `goose fix` numbers them, with none left out and none twice.',
    lint({ matches, emit }) {
      matches.forEach(({ path, captures }, place) => {
        const number = String(place + 1).padStart(5, '0');
        if (captures.number !== number)
          emit({
            path,
            code: 'migration-number',
            message: `This is the migration after ${String(place)} others: its number is ${number}.`,
          });
      });
    },
  },
};

/** Both ways are there, each under its mark, the way up first. */
export async function lint({ read, emit }) {
  const text = await read();
  const [up, down] = ['Up', 'Down'].map((way) =>
    text.search(new RegExp(`^-- \\+goose ${way}\\s*$`, 'm')),
  );
  if (up === -1 || down === -1 || down < up)
    emit({
      code: 'migration-ways',
      message:
        'A migration has the way up under `-- +goose Up`, and after it, under `-- +goose Down`, what undoes it.',
    });
}

export const template = createTemplate(
  ({ captures }) => `-- +goose Up
-- TODO: what ${captures.subject} adds, and why.

-- +goose Down
-- TODO: what undoes it, the last of it first.
`,
);

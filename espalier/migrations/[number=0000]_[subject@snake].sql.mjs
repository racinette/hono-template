import { createTemplate } from 'espalier';

export const description = 'a migration';
export const guidance = `
The database's next step, as SQL. A migration that is committed has been applied somewhere, so it is
never changed: what it got wrong, the next one mends. Run \`npm run db:types\` after adding one.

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
      'Their numbers count from 0001, with none left out and none twice.',
    lint({ matches, emit }) {
      matches.forEach(({ path, captures }, place) => {
        const number = String(place + 1).padStart(4, '0');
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

export const template = createTemplate(
  ({ captures }) => `-- TODO: what ${captures.subject} adds, and why.
`,
);

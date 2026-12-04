import { importsOf, report, sourceOf } from '../../../analysis/source.mjs';

export const description = 'what is worked out without a database';
export const guidance = `
A test that needs a database is in \`test/db/\`, or in \`test/api/\` where it asks the API.
`;

const OF_A_DATABASE = ['test/support/database.ts', 'test/support/api.ts'];

export async function lint(ctx) {
  for (const { node, path } of importsOf(await sourceOf(ctx)))
    if (OF_A_DATABASE.includes(path))
      report(
        ctx,
        node,
        'needs-database',
        'A unit test needs no database: put this one in test/db/.',
      );
}

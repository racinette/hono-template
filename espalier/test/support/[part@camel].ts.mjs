import { importsOf, report, sourceOf } from '../../../analysis/source.mjs';

export const description = 'what several tests stand on';
export const guidance = `
It makes and reads; what is asserted is the test's, so it declares no test and imports no \`assert\`. What every
endpoint has is tested by endpoints of the tests' own, \`things.ts\`, whatever the project's are.

\`context.ts\` and \`pglite.ts\` are what a unit test stands on, and need no service: PostgreSQL in the test's
own process, \`inProcess.ts\`, which \`npm run db:types\` reads too. Where \`database.config.ts\` says
\`engine: 'postgres'\`, \`pglite.ts\` gives the database of \`onServer.ts\` instead, on the server of
\`compose.yaml\`, and the unit tests need that started. \`database.ts\`, \`api.ts\`,
\`dependencies.ts\` and \`proxy.ts\` are an integration test's: a database of its own on the server of
\`compose.yaml\`, the API over it, and a way to take a service away.
`;

/** What declares a test, of `node:test`; its hooks declare none. */
const DECLARING = ['describe', 'it', 'suite', 'test', '*'];

export async function lint(ctx) {
  for (const { node, from, names } of importsOf(await sourceOf(ctx))) {
    if (from === 'node:assert' || from === 'node:assert/strict')
      report(
        ctx,
        node,
        'support-asserts',
        'What is asserted is the test’s: give back what was made or read, and let the test compare it.',
      );
    if (from === 'node:test' && names.some((each) => DECLARING.includes(each)))
      report(
        ctx,
        node,
        'support-tests',
        'A test is declared in a test file: this is what tests stand on.',
      );
  }
}

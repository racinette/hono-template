export const description =
  'the unit tests: each of one file of src/, at its path';
export const guidance = `
\`test/unit/shared/queries/orderOf.test.ts\` tests \`src/shared/queries/orderOf.ts\`, and nothing is here that has no
file of \`src/\` to be of. None needs a service, so \`npm test\` runs without Docker, and the commit hook runs it.

What asks the database is given the one of \`test/support/pglite.ts\`: PostgreSQL in the test's own process, of
the version \`compose.yaml\` has, migrated and empty for each test that asks. It is one session, so what is done
at once and a database that goes away are an integration test's.

An endpoint's test calls its handler, \`route.handle(context, request)\`, with what \`test/support/context.ts\`
makes: \`context()\` gives the database, a log that keeps its lines and the clients the test passes it, with the methods its handler asks, each any
object of the client's type, and \`asked({ params, body })\` a request as it was read. The handler is typed by
its endpoint: what it is given as its schemas read it, and its answer as one of its statuses, with that status's
body, so a test reads the body without a cast once it has asserted the status. A client the test passes
none of fails the test where the handler asks it. Rows are put in and read back through \`given.db\`, never
through another endpoint. An endpoint's \`queries.ts\` has no test of its own: its \`route.test.ts\` runs it.
`;

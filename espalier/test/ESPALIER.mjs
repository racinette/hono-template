export const description = 'the tests';
export const guidance = `
A unit test is of one file of \`src/\`, at that file's own path under \`unit/\`, and needs no service: \`npm test\`
runs them in one process, with PostgreSQL in it where a test asks for a database. An integration test is of
several files together, or of a service as it is: \`npm run test:integration\` runs those on the database and
the cache of \`compose.yaml\` (\`npm run db:up\`), where each file makes a database of its own and drops it.
\`npm run test:rules\` checks the rules of the espalier.

Every endpoint has a unit test, \`route.test.ts\`, which asserts each status it declares, and so has a schema
with a codec or a check of its own. \`npm run untested\` lists the other files of \`src/\` that have none.

Every test runs each time and asserts: none is left out with \`.only\`, \`.skip\` or \`.todo\`.
`;
export const fold = true;

export const description =
  'the integration tests: several files together, and the services as they are';
export const guidance = `
\`npm run test:integration\` runs them, one file after another, on the database and the cache of \`compose.yaml\`
(\`npm run db:up\`). Each file makes a database of its own, \`test/support/database.ts\`, and drops it.

What a unit test cannot say is here: what is asked over HTTP of several endpoints in turn, what two requests do
at once, and what becomes of the API while a service is away.
`;

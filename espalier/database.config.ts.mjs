export const description =
  'where the schema comes from, and what of it the API has types for';
export const guidance = `
The migrations by their files, as globs, which may be another project's or package's: what the tests and
\`npm run db:reset\` give an empty PostgreSQL, all of it, and what \`npm run db:types\` reads where the
project generates its own types. \`tables\` names the tables \`npm run db:types\` writes types for (omitted
where another package exports \`DB\`); \`up\` and \`statement\` say what of a file, and of its statements, is
run, for migrations of another tool's making. \`engine: 'postgres'\` has the unit tests and the types on the
server of \`compose.yaml\`, for a schema PostgreSQL in their own process cannot run: \`npm run check\` then
needs it started. \`scripts/schema.ts\` reads it.
`;

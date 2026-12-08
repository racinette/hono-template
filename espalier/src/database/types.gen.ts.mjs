export const description = 'the tables, generated';
export const optional = true;
export const guidance = `
Written by \`npm run db:types\` from the migrations, after one is added: they are run on a PostgreSQL in the
script's own process, that of the unit tests, so it needs no service, and \`npm run check\` says where the
file is not what the migrations make. Omitted where another package owns the schema and exports \`DB\`, which
\`src/database/types.ts\` imports directly.
`;

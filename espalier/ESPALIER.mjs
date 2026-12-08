export const description = 'an HTTP API over PostgreSQL';
export const guidance = `An HTTP API: Hono serves it, Zod says what it takes and answers, and Kysely asks PostgreSQL.

\`espalier/\` says what belongs where, with a check for each rule in the module that owns the path;
\`analysis/\` holds the few helpers those checks share. ESLint keeps to types and the language.

## Commands

- \`npm run verify\` runs everything below, and starts the database it needs; run it before handing work
  over.
- \`npm run check\` runs what of it needs no database. The commit hook runs it too, once \`npm run hooks\` has
  installed it in the clone.
- \`npm run lint\` checks the structure, and \`npm run lint:code\` the code. \`npm run test:rules\` checks the
  rules themselves: one that changes has a case there that breaks it.
- \`npm run architecture:unlock\` is a person's: it lets the next commit change what is locked or frozen.
- \`npm run guidance\` writes the \`AGENTS.md\` files from \`espalier/\`. They are never edited.
- \`npm run routes\` and \`npm run db:types\` write the \`.gen.ts\` files, and \`npm run openapi\` the API's
  description, \`openapi.json\`, each after what it is generated from has changed. \`npm run fmt\` formats the rest.
- \`npm run db:up\` starts the database, \`npm run db:reset\` makes it afresh, with the schema and no row, and
  \`npm run serve\` runs the API. Each reads where its services are from its file of \`envs/\`, \`envs/serve.env\`, which begins as a copy of
  \`envs/serve.env.example\`, and
  everything else from \`configs/local.json\`, or the file \`ENVIRONMENT\` names.
- \`npm run build\` writes \`dist/\`, the JavaScript of \`src/\`, and \`npm run image\` the image that runs it.
  \`npm run build:wire\` writes \`dist/wire/\`, what a client imports: the schemas of the endpoints, each
  \`.wire.ts\` in the place of the file it is beside.
  Everything else runs the TypeScript itself, by \`tsx\`. A file imports another by the name it has once
  built: \`./schema.js\` for \`schema.ts\`.
`;

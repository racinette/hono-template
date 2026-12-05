export const description = 'the API';
export const guidance = `
\`lib/\` is the template's library, which a project uses as it is. Everything else is the project's: \`app.ts\`
composes the API of \`routes/\` and \`shared/\`, as \`lib/http/\` serves it; \`database/\` and \`clients/\`, the other
services it asks, are below it, and \`bin/\`, the programs themselves, above.

The API connects as two roles. A GET has the one that only reads, and any other method the one that may write
rows; neither may change the schema, which is the migrations' alone, as the role that owns the database.

Each folder's rules say what it may import. Nothing imports a program, and only a program connects to anything:
the API is given what it stands on, and each handler its context.
`;

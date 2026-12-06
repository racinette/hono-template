export const description = 'the API';
export const guidance = `
\`lib/\` is the template's library, which a project uses as it is. Everything else is the project's: \`app.ts\`
composes the API of \`routes/\` and \`shared/\`, as \`lib/http/\` serves it; \`database/\` and \`clients/\`, the other
services it asks, are below it, and \`bin/\`, the programs themselves, above.

The API connects to its database as the one user its environment gives it: which users there are, and what
each may, is the deployment's to say, and nothing here names one. Nor does anything here run a migration on
a database that is kept: that is the tool of the project's choice.
A handler has the database by a type that reads and writes rows, whatever its method, and never changes the schema.

Each folder's rules say what it may import. Nothing imports a program, and only a program connects to anything:
the API is given what it stands on, and each handler its context.
`;

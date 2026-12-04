export const description = 'the API';
export const guidance = `
\`app.ts\` composes the API of \`routes/\`, \`shared/\` and \`http/\`. \`database/\` is below it, and \`bin/\`, the
programs themselves, above.

The API connects as two roles. A GET has the one that only reads, and any other method the one that may write
rows; neither may change the schema, which is the migrations' alone, as the role that owns the database.

Each folder's rules say what it may import. Nothing imports a program, and only a program connects to the
database: the rest is given the connection.
`;

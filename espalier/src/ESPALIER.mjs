export const description = 'the API';
export const guidance = `
\`app.ts\` composes the API of \`routes/\`, \`shared/\` and \`http/\`. It reads the database and writes nothing.
\`database/\` is below it, and \`bin/\`, the programs themselves, above.

Each folder's rules say what it may import. Nothing imports a program, and only a program connects to the
database: the rest is given the connection.
`;

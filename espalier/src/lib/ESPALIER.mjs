export const description =
  'the library: what the template brings, and a project uses as it is';
export const guidance = `
What serves endpoints, connects to the database, makes a client's methods, reads the settings and runs a
program. A project uses it and does not change it: what is the project's own is everywhere else in \`src/\`,
and what several of its endpoints share is in \`shared/\`.

Nothing of the project is in it, so it imports its own files and packages alone, and takes what is the
project's as an argument: its tables as a type, its context, the schema of its settings.
`;

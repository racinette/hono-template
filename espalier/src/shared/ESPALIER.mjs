export const description = 'what two or more endpoints need';
export const guidance = `
By kind: \`schemas/\` for what is read of a URL or written in an answer, \`queries/\` for reads of the
database, \`functions/\` for everything else, and \`sql/\` for what Kysely has no word for. \`methods/\` is what
every endpoint is declared with. What one endpoint
needs is its own, until a second one does.

What several endpoints have alike is a function or a schema each of them calls. None of it declares
routes.
`;

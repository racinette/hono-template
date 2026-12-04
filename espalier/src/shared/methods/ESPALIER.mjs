export const description = 'what an endpoint of each method is declared with';
export const guidance = `
\`GET\`, \`POST\`, \`PUT\`, \`PATCH\` and \`DELETE\`, each in a file of its name and typed for what its method has. What
comes before any endpoint of it is handled is here, as plain code in the order it happens. It is this API's own
choice, where \`http/\` has none.

\`endpoint.ts\` is what they have in common, and everything that is handled goes through it. As it stands it lets
anybody ask, and write. Who may is checked there, by the request's headers and before \`handle\`.
`;
export const fold = true;

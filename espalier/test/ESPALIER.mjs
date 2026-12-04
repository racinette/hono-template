export const description = 'the tests';
export const guidance = `
\`npm test\` runs \`unit/\`, which needs nothing, and \`npm run test:rules\` checks the rules of the espalier.
\`npm run test:db\` and \`npm run test:api\` need the database (\`npm run db:up\`), where each file makes one of
its own and drops it.
`;
export const fold = true;

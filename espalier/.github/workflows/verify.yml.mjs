export const description = '`npm run verify`, on every push and pull request';
export const guidance = `
\`npm run lint\` compares the working tree with its last commit, which says nothing of one already made, so
a pull request is compared with its target's: a migration that is there may not change.
`;

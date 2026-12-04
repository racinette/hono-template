export const description = '`npm run verify`, on every push and pull request';
export const guidance = `
\`npm run lint\` compares the working tree with its last commit, which says nothing of one already made, so
a pull request is compared with its target's by a job of its own, \`locks\`: what is locked or frozen there may
not change. It knows no unlock, so it fails on a change a person allowed, and whoever merges decides.
`;

export const instanceOf = '[script@kebab].ts';
export const description =
  'what breaks a rule, or changes what is locked or frozen';
export const guidance = `
\`npm run lint\` compares the tree with the last commit. \`npm run architecture:unlock\` lets the next commit
change what is locked or frozen, and only a person runs it: whoever needs such a change says which and why,
and waits. In a monorepo workspace its unlock file is named by the workspace's path from the repository root,
so sibling workspaces never share one.
`;

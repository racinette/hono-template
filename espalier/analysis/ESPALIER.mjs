export const description = 'what the rules of the espalier share';
export const guidance = `
\`source.mjs\` reads a TypeScript file: its syntax, what it imports and what it exports. \`checks.mjs\` has
one function for each check that several rules make, and \`tests.mjs\` reads a test file: its tests, and what
each asserts. None knows a folder or a file of the project:
a rule says what is allowed, in its own module.
`;
export const fold = true;

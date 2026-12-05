export const description = 'the settings of each environment';
export const guidance = `
A file for each environment the project runs in, named as \`ENVIRONMENT\` names it: \`local.json\` on a
developer's machine, \`test.json\` for the tests. Each has every setting \`src/config.ts\` says, and no other.
None has a secret or an address: those are the machine's, in its environment variables.
`;

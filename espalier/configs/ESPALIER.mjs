export const description = 'the settings of each environment';
export const guidance = `
A file for each environment the project runs in, named as \`ENVIRONMENT\` names it: \`local.json\` on a
developer's machine, \`test.json\` for the tests, \`production.json\` in the image of \`docker/Dockerfile\`. Each has every setting \`src/config.ts\` says, and no other.
None has a secret or an address: those are the machine's, in its environment variables.

Every environment is declared, \`espalier/configs/<environment>.json.mjs\`, with a line that says what it is, so
the environments are read in one place. Which there are is a person's to decide: a new one, as for a
deployment, is asked for and not added with other work.
`;

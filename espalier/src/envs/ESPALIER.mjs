export const description = 'what the machine sets for each program';
export const guidance = `
A variable is here only where it is a secret or an address, which no repository holds: a URL of the database
with its password, the origin of a service. Everything else that is set is in \`configs/\`, and read by
\`config.ts\`. \`.env.example\` has every variable of every program, as a developer's machine has it.
`;

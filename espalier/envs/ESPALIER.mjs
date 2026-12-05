export const description =
  'what each program reads of its environment on a developer’s machine';
export const guidance = `
An example for each program, \`serve.env.example\` for \`npm run serve\`, which has every variable the program's
schema says, \`src/envs/serve.ts\`, and no other, as the services of \`compose.yaml\` have them. A copy of it
without \`.example\` is what the program reads here, and git ignores it. None has a real secret, as git has it.
`;

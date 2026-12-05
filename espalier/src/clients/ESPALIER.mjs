export const description =
  'the services the API asks, or keeps a connection to';
export const guidance = `
A folder for each: another API, a cache, a store of files. None needs a declaration. To add one:

1. \`npx espalier create src/clients/<service>/\` makes its three files for you to fill in.
2. Its address is in \`src/envs/serve.ts\` and \`envs/serve.env.example\`, its other settings in \`src/config.ts\` and \`configs/\`, its type is in \`Clients\` of \`src/types.ts\`,
   and \`src/bin/shared/dependencies.ts\` makes it, with the others in \`clients\`.
3. A handler has it by its name in the context.

A test gives the client a service of its own, or a handler a client of its own, and asks no service there is.
`;

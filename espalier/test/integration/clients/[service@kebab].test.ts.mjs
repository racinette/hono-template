export const description =
  'a client against its service, or one that stands in for it';
export const guidance = `
Of \`src/clients/[service]/client.ts\`: what it gives of an answer that fits, and the error every other one is,
a service that is away or does not answer among them.
`;

export async function lint(ctx) {
  const client = `src/clients/${ctx.captures.service}/client.ts`;
  if (!(await ctx.files('src/clients/*/client.ts')).includes(client))
    ctx.emit({
      code: 'mirror',
      message: `There is no ${client} for this to test.`,
    });
}

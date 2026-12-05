export const description = 'a script of scripts/, by what it works out';
export const guidance = `
Of \`scripts/[script].ts\`, without a service: \`npm test\` runs it with the unit tests.
`;

export async function lint(ctx) {
  const script = `scripts/${ctx.captures.script}.ts`;
  if (!(await ctx.files('scripts/*.ts')).includes(script))
    ctx.emit({
      code: 'mirror',
      message: `There is no ${script} for this to test.`,
    });
}

import {
  exportsOf,
  importsOf,
  report,
  sourceOf,
} from '../../../analysis/source.mjs';

export const description = 'a program';
export const guidance = `
Thin: it reads its environment by its own schema, \`envs/serve.ts\` for \`serve.ts\`, and the configuration that
names, connects, and calls one function of what it runs. \`npm run\` has it by
its name. It may import anything, and exports nothing, as nothing imports it.
`;

export async function lint(ctx) {
  const own = `src/envs/${ctx.captures.program}.ts`;
  for (const { node, path } of importsOf(await sourceOf(ctx)))
    if (path?.startsWith('src/envs/') && path !== own)
      report(
        ctx,
        node,
        'env-program',
        `A program reads its own environment, ${own}.`,
      );
  for (const { name, node } of exportsOf(await sourceOf(ctx)))
    report(
      ctx,
      node,
      'program',
      `Nothing imports a program: ${name} belongs where it can be used.`,
    );
}

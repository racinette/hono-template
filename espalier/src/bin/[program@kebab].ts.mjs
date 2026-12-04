import { exportsOf, report, sourceOf } from '../../../analysis/source.mjs';

export const description = 'a program';
export const guidance = `
Thin: it reads its configuration, connects, and calls one function of what it runs. \`npm run\` has it by
its name. It may import anything, and exports nothing, as nothing imports it.
`;

export async function lint(ctx) {
  for (const { name, node } of exportsOf(await sourceOf(ctx)))
    report(
      ctx,
      node,
      'program',
      `Nothing imports a program: ${name} belongs where it can be used.`,
    );
}

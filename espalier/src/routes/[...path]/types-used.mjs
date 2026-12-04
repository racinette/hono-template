import {
  exportsOf,
  importsOf,
  sourceOf,
} from '../../../../analysis/source.mjs';

export const aggregate = true;
export const targets = ['**/types.ts'];
export const description = "an endpoint's type is used somewhere";
export const guidance = `
Each type an endpoint's \`types.ts\` exports is imported by another file. One that is not goes, and the file with
the last of them.
`;

export async function lint(ctx) {
  const taken = new Map();
  for (const path of await ctx.files('{src,test}/**/*.ts'))
    for (const { path: from, names } of importsOf(await sourceOf(ctx, path)))
      taken.set(from, [...(taken.get(from) ?? []), ...names]);
  for (const { path } of ctx.matches)
    for (const { name } of exportsOf(await sourceOf(ctx, path)))
      if (!taken.get(path)?.some((each) => [name, '*'].includes(each)))
        ctx.emit({
          path,
          code: 'type-use',
          message: `Nothing imports ${name}: take it out.`,
        });
}

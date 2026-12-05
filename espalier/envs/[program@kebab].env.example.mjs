import { exportsOf, nodesIn, sourceOf, ts } from '../../analysis/source.mjs';

export const description = 'the example of one program’s environment';

/** The variables a schema of an environment says: the fields of its object. */
export async function variablesOf(ctx, file) {
  const [schema] = exportsOf(await sourceOf(ctx, file));
  const object =
    schema?.init &&
    nodesIn(schema.init).find(
      (node) =>
        ts.isCallExpression(node) && node.expression.getText() === 'z.object',
    );
  const [fields] = object?.arguments ?? [];
  return fields && ts.isObjectLiteralExpression(fields)
    ? fields.properties.map((each) => each.name?.getText())
    : [];
}

export async function lint(ctx) {
  const file = `src/envs/${ctx.captures.program}.ts`;
  if (!(await ctx.files('src/envs/*.ts')).includes(file))
    return ctx.emit({
      code: 'env',
      message: `There is no ${file}: an example is of a program's environment, and named as it.`,
    });
  const said = await variablesOf(ctx, file);
  const set = (await ctx.read())
    .split('\n')
    .flatMap(
      (line) => /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line)?.[1] ?? [],
    );
  for (const name of said.filter((each) => !set.includes(each)))
    ctx.emit({
      code: 'env',
      message: `${name} is not here, and ${file} reads it: say what it is on this machine.`,
    });
  for (const name of set.filter((each) => !said.includes(each)))
    ctx.emit({
      code: 'env',
      message: `${name} is not read by ${file}: take it out, or say there what it is.`,
    });
}

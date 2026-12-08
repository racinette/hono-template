import {
  exportsOf,
  importsOf,
  isFileOf,
  isPackageOf,
  nodesIn,
  report,
  sourceOf,
  ts,
} from './source.mjs';

// Each does one check, and is told by the rule that calls it what is allowed there.

/**
 * A file imports only what it may.
 *
 * - `values`: the files it may import anything of, each as it is written (`./schema.js`), by its path
 *   (`src/database/domains.ts`) or as a glob (`src/lib/http/*`)
 * - `types`: those it may import types of, beside them
 * - `packages`: the packages; any where it is left out
 *
 * `why` is the rule in a sentence, for the message.
 */
export function requireImports(
  ctx,
  file,
  { values, types = [], packages },
  why,
) {
  for (const { node, from, path, typeOnly } of importsOf(file)) {
    const named = path ?? from;
    const allowed =
      path === undefined
        ? packages === undefined || isPackageOf(from, packages)
        : [from, path].some((each) =>
            isFileOf(each, typeOnly ? [...values, ...types] : values),
          );
    if (allowed) continue;
    const itsTypes = !typeOnly && path !== undefined && isFileOf(path, types);
    const refused = itsTypes
      ? `Of ${named} only types are imported here.`
      : `${named} is not imported here.`;
    report(ctx, node, 'import', `${refused} ${why}`);
  }
}

/** A file exports one value, under the name given, and types alone beside it. Gives back what the value is set to. */
export function requireOneExport(ctx, file, name) {
  const values = exportsOf(file).filter(({ value }) => value);
  const others = values.filter((each) => each.name !== name);
  for (const { name: other, node } of others)
    report(
      ctx,
      node,
      'one-export',
      `This file exports ${name} and types: ${other} goes in a file of its own, or is not exported.`,
    );
  const found = values.find((each) => each.name === name);
  if (found === undefined)
    ctx.emit({
      code: 'one-export',
      message: `This file exports ${name}.`,
    });
  return found;
}

/**
 * What a constant is declared with: the object given to the function called, that function's name, `by`, and
 * what it is a member of, `of`, where it is called as one: `open.GET({ ... })`. Undefined where it is not a
 * call with one object.
 */
export function declarationOf(exported) {
  const call = exported?.init;
  if (!call || !ts.isCallExpression(call)) return undefined;
  const { expression: called } = call;
  const member =
    ts.isPropertyAccessExpression(called) && ts.isIdentifier(called.expression);
  if (!ts.isIdentifier(called) && !member) return undefined;
  const [given, ...others] = call.arguments;
  if (!given || others.length > 0 || !ts.isObjectLiteralExpression(given))
    return undefined;
  const properties = new Map(
    given.properties.map((each) => [each.name?.getText(), each]),
  );
  return member
    ? { by: called.name.text, of: called.expression.text, properties }
    : { by: called.text, properties };
}

/**
 * Who uses each file of a shared folder: every file outside it that imports the file, or imports one
 * that does, by any chain within the folder. `userOf` gives the name each of those counts as.
 */
export async function usersOf(ctx, folder, userOf) {
  const imports = new Map();
  for (const path of await ctx.files('src/**/*.ts'))
    imports.set(
      path,
      importsOf(await sourceOf(ctx, path)).flatMap((each) => each.path ?? []),
    );
  const users = new Map();
  for (const path of imports.keys()) {
    if (path.startsWith(folder)) continue;
    const reached = new Set([path]);
    for (const each of reached)
      for (const next of imports.get(each) ?? [])
        if (next.startsWith(folder)) reached.add(next);
    for (const each of reached)
      users.set(each, (users.get(each) ?? new Set()).add(userOf(path)));
  }
  return (path) => [...(users.get(path) ?? [])];
}

/** Nothing in the file is of a kind of syntax that has no place in it. */
export function requireNone(ctx, file, isIt, code, message) {
  for (const node of nodesIn(file))
    if (isIt(node)) report(ctx, node, code, message);
}

/**
 * A file that stands in the place of another where it is built for a client, `stored.wire.ts` for `stored.ts`: that
 * file is there, and the two export the same values, so that what imports the one has them of the other too.
 * It imports no file that has one such beside it as that one: in its place it is that file.
 */
export async function requireCounterpart(ctx) {
  const counterpart = ctx.path.replace(/\.wire\.ts$/, '.ts');
  const file = await sourceOf(ctx);
  if (!(await ctx.files(counterpart)).includes(counterpart)) {
    ctx.emit({
      code: 'counterpart',
      message: `There is no ${counterpart} for this to stand in the place of.`,
    });
    return;
  }
  const valuesOf = (source) =>
    exportsOf(source)
      .filter(({ value }) => value)
      .map(({ name }) => name);
  const own = valuesOf(file);
  const its = valuesOf(await sourceOf(ctx, counterpart));
  const missing = its.filter((name) => !own.includes(name));
  const extra = own.filter((name) => !its.includes(name));
  if (missing.length > 0)
    ctx.emit({
      code: 'counterpart',
      message: `${counterpart} exports ${missing.join(', ')}, and this does not: what imports it of the one has it of the other.`,
    });
  for (const name of extra)
    report(
      ctx,
      exportsOf(file).find((each) => each.name === name)?.node ?? file,
      'counterpart',
      `${counterpart} exports no ${name}: what is here is what is there, as a client has it.`,
    );
  for (const { node, path } of importsOf(file))
    if (path?.endsWith('.wire.ts'))
      report(
        ctx,
        node,
        'counterpart',
        `Import ${path.replace(/\.wire\.ts$/, '.ts')}, which is ${path} where this is built.`,
      );
}

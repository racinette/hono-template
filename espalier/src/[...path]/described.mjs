import {
  bare,
  calledIn,
  nodesIn,
  report,
  setIn,
  sourceOf,
  ts,
  exportsOf,
  valueNodesIn,
} from '../../../analysis/source.mjs';

export const targets = ['{routes/**/schema,shared/schemas/*}.ts'];
export const description = 'what the API takes and answers is described';
export const guidance = `
Each schema of an endpoint, each object in one and each field has its \`.describe('...')\`: who reads the API's
description sees neither the code nor its comments. Say what the name and the type do not: the unit, the order,
what null means, or what leaving it out does. Of a \`title\`, \`'The title.'\` says nothing.

It is the last of what is said of it, but for \`.optional()\`, \`.nullable()\`, \`.default(...)\` and \`.readonly()\`. A field that
is a schema or a field described elsewhere has that description. A value of \`stored.ts\` or \`stored.wire.ts\` has none, as it means
another thing in each field, and neither has what a cursor is made of, which nobody sees.
`;

/** What a description stays with, put around what has it. */
const AROUND = ['default', 'nullable', 'nullish', 'optional', 'readonly'];
const OBJECTS = ['looseObject', 'object', 'strictObject'];
/** What adds fields to an object. */
const ADDING = ['extend', 'safeExtend'];

const isObject = (node) => {
  const { on, method } = calledIn(node);
  return on?.getText() === 'z' && OBJECTS.includes(method);
};

/** All that is called on a node, one after the other: the schema it begins. */
function chainOf(node) {
  while (
    ts.isPropertyAccessExpression(node.parent) &&
    ts.isCallExpression(node.parent.parent) &&
    node.parent.parent.expression === node.parent
  )
    node = node.parent.parent;
  return node;
}

/** What a name is set to, in the file or in one of the shared schemas. */
const setTo = (ctx, file, name) =>
  setIn(ctx, file, name, 'src/shared/schemas/');

/** Whether a schema has a description, its own or that of what it is. */
async function isDescribed(ctx, schema) {
  const node = bare(schema);
  const { by, given, method, on } = calledIn(node);
  if (by === 'errorNamed') return true;
  if (method === 'describe') {
    const [said] = given;
    return !!said && !(ts.isStringLiteralLike(said) && !said.text.trim());
  }
  if (AROUND.includes(method)) return isDescribed(ctx, on);
  const file = node.getSourceFile();
  if (ts.isIdentifier(node)) {
    const init = await setTo(ctx, file, node.text);
    return !!init && isDescribed(ctx, init);
  }
  if (!ts.isPropertyAccessExpression(node)) return false;
  // A field of several, as `facts.title`.
  const fields = await setTo(ctx, file, node.expression.getText());
  const field =
    fields &&
    ts.isObjectLiteralExpression(bare(fields)) &&
    bare(fields).properties.find(
      (each) => each.name?.getText() === node.name.text,
    );
  return !!field && isDescribed(ctx, valueOf(field));
}

/** The schema of a field, however it is written. */
function valueOf(field) {
  if (ts.isPropertyAssignment(field)) return field.initializer;
  if (ts.isShorthandPropertyAssignment(field)) return field.name;
  const returned = nodesIn(field).find(ts.isReturnStatement)?.expression;
  return returned ?? field;
}

const isZod = (node) => ts.isIdentifier(node) && node.text === 'z';

/** What a chain of method calls begins with. */
function rootOf(node) {
  let at = bare(node);
  while (calledIn(at).on) at = bare(calledIn(at).on);
  return at;
}

/** Whether a property's value is a Zod schema rather than plain data in a lookup table. */
async function isSchemaValue(ctx, value, visited = new Set()) {
  const node = bare(value);
  if (visited.has(node)) return false;
  visited.add(node);
  if (valueNodesIn(node).some(isZod)) return true;
  if (await isDescribed(ctx, node)) return true;
  const root = rootOf(node);
  if (ts.isIdentifier(root) && root.text.endsWith('Schema')) return true;
  if (ts.isPropertyAccessExpression(root)) {
    const fields = await setTo(
      ctx,
      node.getSourceFile(),
      root.expression.getText(),
    );
    const field =
      fields &&
      ts.isObjectLiteralExpression(bare(fields)) &&
      bare(fields).properties.find(
        (each) => each.name?.getText() === root.name.text,
      );
    if (field && !ts.isSpreadAssignment(field))
      return isSchemaValue(ctx, valueOf(field), visited);
  }
  return false;
}

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  const nodes = nodesIn(file);
  const constants = file.statements
    .filter(ts.isVariableStatement)
    .flatMap((each) => [...each.declarationList.declarations]);
  // What a cursor is made of, which is no part of the description.
  const unseen = nodes
    .filter((node) => calledIn(node).by === 'cursorOf')
    .flatMap(({ arguments: given }) => given.map((each) => each.getText()));
  const seen = nodes.filter((node) => {
    const within = constants.find(
      (each) => each.pos <= node.pos && node.end <= each.end,
    );
    return !within || !unseen.includes(within.name.getText());
  });

  const schemas = new Map();
  if (!/\/stored(\.wire)?\.ts$/.test(ctx.path))
    for (const { init, name } of exportsOf(file))
      // A body that is no JSON is no schema: `streamed(...)` and `streaming(...)` say its types, and nothing reads it.
      if (
        init &&
        name.endsWith('Schema') &&
        !['streamed', 'streaming', 'events'].includes(calledIn(init).by)
      )
        schemas.set(bare(init), name);
  for (const node of seen.filter(isObject)) {
    const schema = chainOf(node);
    const constant = constants.find(
      ({ initializer }) => initializer && bare(initializer) === schema,
    );
    schemas.set(schema, constant?.name.getText() ?? 'This object');
  }
  for (const [schema, name] of schemas)
    if (!(await isDescribed(ctx, schema)))
      report(
        ctx,
        schema,
        'schema-description',
        `${name} has no description: end it in .describe('...').`,
      );

  const objectArgs = seen
    .filter((node) => isObject(node) || ADDING.includes(calledIn(node).method))
    .flatMap(({ arguments: given }) => [...given])
    .map(bare);
  const usedAsFields = new Set([
    ...objectArgs.filter(ts.isIdentifier).map((node) => node.text),
    ...objectArgs
      .filter(ts.isObjectLiteralExpression)
      .flatMap(({ properties }) => [...properties])
      .filter(ts.isSpreadAssignment)
      .map(({ expression }) => bare(expression))
      .filter(ts.isIdentifier)
      .map((node) => node.text),
  ]);
  const groups = objectArgs.filter(ts.isObjectLiteralExpression);
  for (const each of constants) {
    if (!seen.includes(each) || !each.initializer) continue;
    const literal = bare(each.initializer);
    if (!ts.isObjectLiteralExpression(literal)) continue;
    let isGroup = usedAsFields.has(each.name.getText());
    if (!isGroup)
      for (const field of literal.properties)
        if (
          !ts.isSpreadAssignment(field) &&
          (await isSchemaValue(ctx, valueOf(field)))
        ) {
          isGroup = true;
          break;
        }
    if (isGroup) groups.push(literal);
  }
  for (const field of groups.flatMap(({ properties }) => [...properties])) {
    // What is spread is described where it is written.
    if (ts.isSpreadAssignment(field)) continue;
    if (!(await isDescribed(ctx, valueOf(field))))
      report(
        ctx,
        field,
        'field-description',
        `${field.name.getText()} has no description: end it in .describe('...').`,
      );
  }
}

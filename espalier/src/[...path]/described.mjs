import {
  exportsOf,
  importsOf,
  nodesIn,
  report,
  sourceOf,
  ts,
} from '../../../analysis/source.mjs';

export const targets = ['{routes/**/schema,shared/schemas/*}.ts'];
export const description = 'what the API takes and answers is described';
export const guidance = `
Each schema of an endpoint, each object in one and each field has its \`.describe('...')\`: who reads the API's
description sees neither the code nor its comments. Say what the name and the type do not: the unit, the order,
what null means, or what leaving it out does. Of a \`title\`, \`'The title.'\` says nothing.

It is the last of what is said of it, but for \`.optional()\`, \`.nullable()\`, \`.default(...)\` and \`.readonly()\`. A field that
is a schema or a field described elsewhere has that description. A value of \`stored.ts\` has none, as it means
another thing in each field, and neither has what a cursor is made of, which nobody sees.
`;

/** What a description stays with, put around what has it. */
const AROUND = ['default', 'nullable', 'nullish', 'optional', 'readonly'];
const OBJECTS = ['looseObject', 'object', 'strictObject'];
/** What adds fields to an object. */
const ADDING = ['extend', 'safeExtend'];

/** An expression without what TypeScript alone has of it. */
function bare(node) {
  while (
    ts.isSatisfiesExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isParenthesizedExpression(node)
  )
    node = node.expression;
  return node;
}

/** The method a node calls, and what it is called on. */
function calledIn(node) {
  if (!ts.isCallExpression(node)) return {};
  const { arguments: given, expression } = node;
  return ts.isPropertyAccessExpression(expression)
    ? { on: expression.expression, method: expression.name.text, given }
    : { by: expression.getText(), given };
}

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

/** What a name is set to: by the file itself, or by the one it is imported from. */
async function setTo(ctx, file, name) {
  for (const statement of file.statements) {
    if (ts.isVariableStatement(statement))
      for (const each of statement.declarationList.declarations)
        if (each.name.getText() === name) return each.initializer;
    if (!ts.isImportDeclaration(statement)) continue;
    const named = statement.importClause?.namedBindings;
    if (!named || !ts.isNamedImports(named)) continue;
    const taken = named.elements.find((each) => each.name.text === name);
    if (!taken) continue;
    const { path } = importsOf(file).find(({ node }) => node === statement);
    if (!path?.startsWith('src/shared/schemas/')) return undefined;
    const original = (taken.propertyName ?? taken.name).text;
    return exportsOf(await sourceOf(ctx, path)).find(
      (each) => each.name === original,
    )?.init;
  }
  return undefined;
}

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
  if (!ctx.path.endsWith('/stored.ts'))
    for (const { init, name } of exportsOf(file))
      if (init && name.endsWith('Schema')) schemas.set(bare(init), name);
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

  const groups = [
    ...seen
      .filter(
        (node) => isObject(node) || ADDING.includes(calledIn(node).method),
      )
      .flatMap(({ arguments: given }) => [...given]),
    ...constants
      .filter((each) => seen.includes(each))
      .flatMap(({ initializer }) => initializer ?? []),
  ]
    .map(bare)
    .filter(ts.isObjectLiteralExpression);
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

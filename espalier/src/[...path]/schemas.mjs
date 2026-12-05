import { requireNone } from '../../../analysis/checks.mjs';
import {
  exportsOf,
  nodesIn,
  report,
  sourceOf,
  ts,
} from '../../../analysis/source.mjs';

export const targets = ['{clients,http,routes,shared}/**/*.ts'];
export const description = 'a schema says what it is written as';
export const guidance = `
An exported schema is named \`...Schema\` and ends in \`satisfies JsonSchema\`: what it is written as is JSON,
or it does not compile. One of a URL's parameters ends in \`satisfies UrlSchema\`: what it reads is text.
Nothing is of \`z.coerce\`, which reads \`0x10\` as 16 and an empty text as 0. Both types are of \`src/http/types.ts\`.

An object is a constant of its own, and never written inside another schema: \`z.array(itemSchema)\`, with
\`const itemSchema = z.object({ ... })\` above it. One no other file uses is not exported. None is
changed afterwards by \`.strip()\`, which makes a strict one drop what it does not know.
`;

const isZod = (node) => ts.isIdentifier(node) && node.text === 'z';

/** What a constant is asserted to be, as \`satisfies\` says it. */
const asserted = (init) =>
  ts.isSatisfiesExpression(init) ? init.type.getText() : undefined;

const isCoerce = (node) =>
  ts.isPropertyAccessExpression(node) &&
  isZod(node.expression) &&
  node.name.text === 'coerce';

/** Whether a node is an object's schema being made: `z.object(...)` or a stricter or looser one. */
const isObject = (node) =>
  ts.isCallExpression(node) &&
  ts.isPropertyAccessExpression(node.expression) &&
  isZod(node.expression.expression) &&
  /^(object|strictObject|looseObject)$/.test(node.expression.name.text);

/** Whether a node is given to a call, or is in an object or a list that no function makes. */
function isInside(node) {
  const above = [];
  for (let at = node; at.parent; at = at.parent) {
    if (ts.isCallExpression(at.parent) && at.parent.arguments.includes(at))
      return true;
    above.push(at.parent);
  }
  return (
    above.some(
      (each) =>
        ts.isObjectLiteralExpression(each) || ts.isArrayLiteralExpression(each),
    ) && !above.some((each) => ts.isFunctionLike(each))
  );
}

export async function lint(ctx) {
  requireNone(
    ctx,
    await sourceOf(ctx),
    (node) => isObject(node) && isInside(node),
    'schema-inside',
    'Make this object a constant of its own, named ...Schema, and use that here.',
  );
  requireNone(
    ctx,
    await sourceOf(ctx),
    isCoerce,
    'coerce',
    'Say how it is written: a number of a URL is wholeNumber({ min, max }) of src/http/.',
  );
  requireNone(
    ctx,
    await sourceOf(ctx),
    (node) =>
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'strip' &&
      node.arguments.length === 0,
    'strip',
    'An object that drops what it does not know is made with z.object, and one that refuses it with z.strictObject: .strip() is neither said.',
  );
  for (const { name, node, init } of exportsOf(await sourceOf(ctx))) {
    if (!init) continue;
    const isSchema =
      name.endsWith('Schema') ||
      (ts.isCallExpression(init) && nodesIn(init).some(isZod)) ||
      /^(Json|Url)Schema$/.test(asserted(init));
    if (!isSchema) continue;
    if (!name.endsWith('Schema'))
      report(
        ctx,
        node,
        'schema-name',
        `${name} is a schema: name it ${name}Schema.`,
      );
    if (!/^(Json|Url)Schema$/.test(asserted(init)))
      report(
        ctx,
        node,
        'schema-form',
        `${name} ends in \`satisfies JsonSchema\`, or of a URL's parameters in \`satisfies UrlSchema\`.`,
      );
  }
}

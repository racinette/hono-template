import { requireNone } from '../../../analysis/checks.mjs';
import {
  bare,
  calledIn,
  exportsOf,
  nodesIn,
  report,
  setIn,
  sourceOf,
  ts,
  valueNodesIn,
} from '../../../analysis/source.mjs';

export const targets = ['{clients,lib/http,routes,shared}/**/*.ts'];
export const description = 'a schema says what it is written as';
export const guidance = `
An exported schema is named \`...Schema\` and ends in \`satisfies JsonSchema\`: what it is written as is JSON,
or it does not compile. One of a URL's parameters ends in \`satisfies UrlSchema\`: what it reads is text.
Nothing is of \`z.coerce\`, which reads \`0x10\` as 16 and an empty text as 0. Both types are of \`src/lib/http/types.ts\`.

An object is a constant of its own, and never written inside another schema: \`z.array(itemSchema)\`, with
\`const itemSchema = z.object({ ... })\` above it. One no other file uses is not exported.

What an object does with the fields it does not know is said as it is made, by \`z.object\`, \`z.strictObject\` or
\`z.looseObject\`, and never after, by \`.strict()\`, \`.loose()\`, \`.passthrough()\` or \`.strip()\`. What zod calls deprecated,
as \`z.string().email()\` for \`z.email()\`, the linter refuses.

What a schema reads another way than it is written is a codec, \`z.codec(from, to, { decode, encode })\`, and never
\`.transform(...)\` or \`z.preprocess(...)\`: those go one way, and zod throws where it writes by a schema that has
one, as the server does every answer and a URL's parameters.

\`.refine(...)\` is the last of what shapes an object: zod throws at \`.partial()\`, \`.pick()\`, \`.omit()\` and
\`.extend()\` of one that has it, as the file is loaded. So it is \`z.strictObject(facts).partial().refine(...)\`, and
an object of the same fields with other checks is made of the fields, not of the refined one.
`;

/** What changes how an object treats the fields it does not know, and how that is said instead. */
const SAID_AT_FIRST = {
  strict: 'z.strictObject({ ... })',
  loose: 'z.looseObject({ ... })',
  passthrough: 'z.looseObject({ ... })',
  strip: 'z.object({ ... })',
};
/** What zod refuses to do, as it is called, to an object that has a check of its own. */
const RESHAPING = ['extend', 'omit', 'partial', 'pick'];
const REFINING = ['check', 'refine', 'superRefine'];

/** Whether a schema has a check of its own: in what is called on it, or in what it is named as. */
async function isRefined(ctx, schema, known = new Set()) {
  const node = bare(schema);
  const { on, method } = calledIn(node);
  if (on) return REFINING.includes(method) || isRefined(ctx, on, known);
  if (!ts.isIdentifier(node)) return false;
  const file = node.getSourceFile();
  const name = `${file.fileName} ${node.text}`;
  if (known.has(name)) return false;
  known.add(name);
  const init = await setIn(ctx, file, node.text, 'src/');
  return !!init && isRefined(ctx, init, known);
}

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
    'Say how it is written: a number of a URL is wholeNumber({ min, max }) of src/lib/http/.',
  );
  const file = await sourceOf(ctx);
  for (const node of nodesIn(file)) {
    const { on, method, given } = calledIn(node);
    if (!on) continue;
    if (given.length === 0 && Object.hasOwn(SAID_AT_FIRST, method))
      report(
        ctx,
        node,
        'object-kind',
        `What an object does with the fields it does not know is said as it is made: ${SAID_AT_FIRST[method]}, and no .${method}() after.`,
      );
    if (method === 'transform' || (isZod(on) && method === 'preprocess'))
      report(
        ctx,
        node,
        'one-way',
        `.${method}() goes one way, and zod throws where it writes by a schema that has one: make it a codec, z.codec(from, to, { decode, encode }).`,
      );
    if (RESHAPING.includes(method) && (await isRefined(ctx, on)))
      report(
        ctx,
        node,
        'refined',
        `This object has a .refine() already, and zod throws at .${method}() of one: put .${method}() before it, or make another object of the same fields.`,
      );
  }
  for (const { name, node, init } of exportsOf(await sourceOf(ctx))) {
    if (!init) continue;
    // A body that is no JSON is no schema: `streamed(...)` and `streaming(...)` say its types, and nothing reads it.
    if (
      ts.isCallExpression(init) &&
      ['streamed', 'streaming', 'events'].includes(init.expression.getText())
    )
      continue;
    const value = bare(init);
    const isSchema =
      name.endsWith('Schema') ||
      (ts.isCallExpression(value) && valueNodesIn(value).some(isZod)) ||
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

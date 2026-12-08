import { createTemplate } from 'espalier';
import { requireImports } from '../../../../analysis/checks.mjs';
import {
  bare,
  calledIn,
  exportsOf,
  nodesIn,
  report,
  setIn,
  sourceOf,
  ts,
} from '../../../../analysis/source.mjs';

export const description = 'what it reads of a request, and what it answers';
export const guidance = `
The zod schemas of the endpoint, the one definition of each: what it is written as, and what it is written from.
Their names are the same in every endpoint: \`paramsSchema\`, \`querySchema\`, \`bodySchema\` and \`answerSchema\`, the
answer where it went well. An error only this endpoint has is here too, named by its code:
\`orderSentSchema = errorNamed('orderSent', ...)\`; one of several, as \`z.discriminatedUnion('error', [...])\` of them,
is named for what they are together.

Beside them is what a client needs of this endpoint alone, and imports with them: the schema of a part of
the answer, a constant of what it reads, or a function of what it answers. What another endpoint needs too is
in \`shared/\`. A client imports this file as \`npm run build:wire\` writes it, \`dist/wire/\`, where each
\`.wire.ts\` stands in the place of the file it is beside: a codec of \`stored.ts\` is its JSON there.

A value the database holds is a codec of \`shared/schemas/stored.ts\`, so the route gives the rows as they were
read. What another endpoint has too is in \`shared/schemas/\`, and given on under the name it has here:
\`export { orderSchema as answerSchema } from '#src/shared/schemas/orders.js'\`.

A query is of \`z.strictObject\` too, and what a parameter is where it is left out is said here, by
\`.default(...)\`, so the handler always has it and the API's description says it. A number is a
\`wholeNumber({ min, max })\` of \`src/lib/http/\`. The parameters of the path are named as its folders are:
\`paramsSchema\` of \`orders/[order]/GET/\` is \`z.object({ order: ... })\`.

A body is of \`z.strictObject\`, which refuses a field it does not know, where \`z.object\` drops it and a
misspelt one is lost, and so is each object in it. Its fields have the bounds of their columns, as
what a column refuses is a 500. One of a PATCH is \`.partial()\`, and refuses to change nothing.

A body that is no JSON, a picture or any file, no schema reads: \`bodySchema\` is then
\`streamed({ types: ['image/png'], mostBytes: 5_000_000 })\` of \`src/lib/http/\`, which says the types it may be of
and the most bytes it may have, and the handler has its bytes as they come, \`body.stream\`. An answer that is
none is \`answerSchema = streaming(['image/png'])\`, and the handler gives \`reply(200, { type, stream })\`.
One that goes on, as server-sent events, is \`answerSchema = events(priceSchema)\`, of the schema that writes the
data of each, and the handler gives them as an \`async function*\` yields them, \`{ data }\`.

It imports zod and other schemas alone, and nothing of how an answer is read.
`;

const NAMES = ['paramsSchema', 'querySchema', 'bodySchema', 'answerSchema'];

/** The codes of the errors a schema is made of. */
const codesIn = (init) =>
  nodesIn(init).flatMap((node) =>
    ts.isCallExpression(node) &&
    node.expression.getText() === 'errorNamed' &&
    node.arguments[0] &&
    ts.isStringLiteral(node.arguments[0])
      ? [node.arguments[0].text]
      : [],
  );

const SHARED = 'src/shared/schemas/';

/** The objects a schema is made of, through what it names, and whether each is in the file being checked. */
async function objectsOf(ctx, schema, known = new Set()) {
  const file = schema.getSourceFile();
  const found = [];
  // What a cursor is made of is no field: it is one text.
  const unread = nodesIn(schema)
    .filter((node) => calledIn(node).by === 'cursorOf')
    .flatMap(nodesIn);
  for (const node of nodesIn(schema)) {
    if (unread.includes(node)) continue;
    const { on, method } = calledIn(node);
    if (
      on?.getText() === 'z' &&
      /^(object|strictObject|looseObject)$/.test(method)
    )
      found.push({ node, kind: method, local: file.fileName === ctx.path });
    const isName =
      ts.isIdentifier(node) &&
      !(
        ts.isPropertyAccessExpression(node.parent) && node.parent.name === node
      ) &&
      !(ts.isPropertyAssignment(node.parent) && node.parent.name === node);
    if (!isName || known.has(`${file.fileName} ${node.text}`)) continue;
    known.add(`${file.fileName} ${node.text}`);
    const init = await setIn(ctx, file, node.text, SHARED);
    if (init) found.push(...(await objectsOf(ctx, init, known)));
  }
  return found;
}

/** Whether an object says by itself what becomes of the fields it does not know. */
function saysOfOthers(object) {
  for (let node = object; ; node = node.parent.parent) {
    const { parent } = node;
    if (
      !ts.isPropertyAccessExpression(parent) ||
      !ts.isCallExpression(parent.parent)
    )
      return false;
    if (parent.name.text === 'catchall') return true;
  }
}

/** The names of the fields a schema of an object has, undefined where they cannot be read. */
async function fieldsOf(ctx, schema) {
  const node = bare(schema);
  const { on, method, given } = calledIn(node);
  if (
    on?.getText() === 'z' &&
    /^(object|strictObject|looseObject)$/.test(method)
  ) {
    const [fields] = given;
    if (!fields || !ts.isObjectLiteralExpression(fields)) return undefined;
    if (!fields.properties.every((each) => each.name)) return undefined;
    return fields.properties.map((each) => each.name.getText());
  }
  if (/^(describe|readonly|meta)$/.test(method)) return fieldsOf(ctx, on);
  if (!ts.isIdentifier(node)) return undefined;
  const init = await setIn(ctx, node.getSourceFile(), node.text, SHARED);
  return init && fieldsOf(ctx, init);
}

/** That the parameters are those of the path, and that nothing asked for is dropped unsaid. */
async function requireRead(ctx, file) {
  const exported = exportsOf(file);
  const at = (name) => exported.find((each) => each.name === name);

  const inPath = paramsOf(ctx.captures);
  const params = at('paramsSchema');
  const init = params && (await setIn(ctx, file, 'paramsSchema', SHARED));
  const read = params ? init && (await fieldsOf(ctx, init)) : [];
  const said = (names) => names.join(', ') || 'none';
  if (!read)
    report(
      ctx,
      params.node,
      'params-name',
      'paramsSchema is written as z.object({ ... }), with a field for each parameter of the path.',
    );
  else if (read.toSorted().join() !== inPath.toSorted().join())
    report(
      ctx,
      params?.node ?? file,
      'params-name',
      `The path has the parameters ${said(inPath)}, and paramsSchema reads ${said(read)}: name them alike.`,
    );

  for (const [name, lost] of [
    ['querySchema', 'parameter'],
    ['bodySchema', 'field'],
  ]) {
    const whole = at(name) && (await setIn(ctx, file, name, SHARED));
    if (!whole) continue;
    for (const { node, kind, local } of await objectsOf(ctx, whole))
      if (kind === 'object' && !saysOfOthers(node))
        report(
          ctx,
          local ? node : at(name).node,
          'strict',
          `${name} drops a ${lost} it does not know, so a misspelt one is lost: make ${
            local
              ? 'this object'
              : `the object of ${node.getSourceFile().fileName}`
          } with z.strictObject.`,
        );
  }
}

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  requireImports(
    ctx,
    file,
    {
      values: [
        'src/shared/schemas/*',
        'src/lib/http/cursor.ts',
        'src/lib/http/events.ts',
        'src/lib/http/streamed.ts',
        'src/lib/http/wholeNumber.ts',
      ],
      types: ['src/lib/http/types.ts'],
      packages: ['zod'],
    },
    'A schema is of zod and other schemas alone, and of nothing of how an answer is read.',
  );
  for (const { name, node, init, value } of exportsOf(file)) {
    if (!value || NAMES.includes(name)) continue;
    // One error is named by its code; several together, for what they are.
    const codes = new Set(init ? codesIn(init) : []);
    const [code] = codes;
    if (codes.size === 1 && name !== `${code}Schema`)
      report(
        ctx,
        node,
        'endpoint-schema',
        `${name} is the error ${code}: name it ${code}Schema.`,
      );
  }
  await requireRead(ctx, file);
}

/** The endpoint's method, its last folder. */
export const methodOf = ({ segment }) => segment.at(-1);
/** The parameters of its path. */
export const paramsOf = ({ segment }) =>
  segment
    .filter((step) => step.startsWith('['))
    .map((step) => step.slice(1, -1));

export const template = createTemplate(({ captures }) => {
  const method = methodOf(captures);
  const params = paramsOf(captures);
  const ofUrl = params.length > 0 || method === 'DELETE';
  const answers = method !== 'DELETE';
  const forms = [answers && 'JsonSchema', ofUrl && 'UrlSchema'].filter(Boolean);
  const parts = [
    `import { z } from 'zod';
import type { ${forms.join(', ')} } from '#src/lib/http/types.js';
`,
  ];
  if (ofUrl)
    parts.push(`export const paramsSchema = z
  .object({
${params
  .map(
    (
      name,
    ) => `    // TODO: its form, or a codec of src/shared/schemas/stored.ts.
    ${name}: z.string().describe('TODO: what it names.'),`,
  )
  .join('\n')}
  })
  .describe('TODO: which one it is.') satisfies UrlSchema;
`);
  if (['POST', 'PUT', 'PATCH'].includes(method))
    parts.push(`export const bodySchema = z
  .strictObject({
    // TODO: its members, each with the bounds of its column and a description.
  })
  .describe('TODO: what it takes.') satisfies JsonSchema;
`);
  if (answers)
    parts.push(`export const answerSchema = z
  .object({
    // TODO: its members, from src/shared/schemas/stored.ts where the database holds them, each with a description.
  })
  .readonly()
  .describe('TODO: what it answers.') satisfies JsonSchema;
`);
  return parts.join('\n');
});

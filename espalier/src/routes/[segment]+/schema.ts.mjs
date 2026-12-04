import { createTemplate } from 'espalier';
import { requireImports } from '../../../../analysis/checks.mjs';
import {
  exportsOf,
  nodesIn,
  report,
  sourceOf,
  ts,
} from '../../../../analysis/source.mjs';

export const description = 'what it reads of a request, and what it answers';
export const guidance = `
The zod schemas of the endpoint, the one definition of each: what it is written as, and what it is written from.
Their names are the same in every endpoint: \`paramsSchema\`, \`querySchema\`, \`bodySchema\` and \`answerSchema\`, the
answer where it went well. An error only this endpoint has is here too, named by its code:
\`orderSentSchema = errorNamed('orderSent', ...)\`.

Each schema here and each field in it, at any depth, has its \`.describe('...')\`, or the API is not served: who
reads the API's description sees neither the code nor its comments. Say what the name and the type do not: the
unit, the order, what null means, or what leaving it out does. Of a \`title\`, \`'The title.'\` says nothing. A
shared value, such as a moment, has no description of its own, as it means another thing in each field.

A value the database holds is a codec of \`shared/schemas/stored.ts\`, so the route gives the rows as they were
read. What another endpoint has too is in \`shared/schemas/\`, and given on under the name it has here:
\`export { orderSchema as answerSchema } from '#src/shared/schemas/orders.ts'\`.

A query is of \`z.strictObject\` too, and what a parameter is where it is left out is said here, by
\`.default(...)\`, so the handler always has it and the API's description says it. A number is a
\`wholeNumber({ min, max })\` of \`src/http/\`. The parameters of the path are named as its folders are.

A body is of \`z.strictObject\`, which refuses a field it does not know, where \`z.object\` drops it and a
misspelt one is lost: an API with such a body is not served. Its fields have the bounds of their columns, as
what a column refuses is a 500. One of a PATCH is \`.partial()\`, and refuses to change nothing.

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

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  requireImports(
    ctx,
    file,
    {
      values: [
        'src/shared/schemas/*',
        'src/http/cursor.ts',
        'src/http/wholeNumber.ts',
      ],
      types: ['src/http/types.ts'],
      packages: ['zod'],
    },
    'A schema is of zod and other schemas alone, and of nothing of how an answer is read.',
  );
  for (const { name, node, init, value } of exportsOf(file)) {
    if (!value || NAMES.includes(name)) continue;
    const [code] = init ? codesIn(init) : [];
    if (name !== `${code}Schema`)
      report(
        ctx,
        node,
        'endpoint-schema',
        code
          ? `${name} is the error ${code}: name it ${code}Schema.`
          : `An endpoint's schemas are ${NAMES.join(', ')}, and an error's by its code: ${name} is none.`,
      );
  }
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
import type { ${forms.join(', ')} } from '#src/http/types.ts';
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

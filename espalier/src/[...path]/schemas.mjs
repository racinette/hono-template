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
`;

const isZod = (node) => ts.isIdentifier(node) && node.text === 'z';

/** What a constant is asserted to be, as \`satisfies\` says it. */
const asserted = (init) =>
  ts.isSatisfiesExpression(init) ? init.type.getText() : undefined;

const isCoerce = (node) =>
  ts.isPropertyAccessExpression(node) &&
  isZod(node.expression) &&
  node.name.text === 'coerce';

export async function lint(ctx) {
  requireNone(
    ctx,
    await sourceOf(ctx),
    isCoerce,
    'coerce',
    'Say how it is written: a number of a URL is wholeNumber({ min, max }) of src/http/.',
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

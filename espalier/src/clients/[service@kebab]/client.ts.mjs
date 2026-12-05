import { createTemplate } from 'espalier';
import {
  requireImports,
  requireOneExport,
} from '../../../../analysis/checks.mjs';
import {
  bare,
  calledIn,
  importsOf,
  nodesIn,
  report,
  sourceOf,
  ts,
} from '../../../../analysis/source.mjs';

export const description = 'the calls, made of its configuration';
export const guidance = `
One function, named as the folder is, which makes the client of its settings and connects to nothing yet. It
gives an object of the client's methods, each made by \`method\` of \`src/lib/clients/method.ts\`:

\`\`\`ts
priceOf: method({
  output: priceSchema.nullable(),
  run: async (item: string) => { ... },
}),
\`\`\`

\`run\` asks the service however it must, and may give anything. \`output\` is a schema of \`schema.ts\`, and reads
it: a handler has \`{ output }\`, which is what the schema says, or \`{ error }\`, which is what \`run\` threw or why
its output did not fit. So \`run\` catches nothing, and a handler cannot forget that a service fails.

Each call ends in a given time: one of \`fetch\` has a \`signal\`, \`AbortSignal.timeout(...)\`, which is of the
whole answer, and one of a package that package's own limit. Nothing is asked again.

Every client has a \`close\`, the one member that is no \`method\`, which ends what it keeps open and is called
once, as the program stops. One that keeps nothing open has an empty one: \`() => Promise.resolve()\`.

It imports its own files, \`method\` and packages, and nothing else of \`src/\`.
`;

export const nameOf = ({ service }) =>
  service.replace(/-(\w)/g, (_, letter) => letter.toUpperCase());

const isFetch = (node) =>
  ts.isCallExpression(node) &&
  /^(globalThis\.)?fetch$/.test(node.expression.getText());
const hasSignal = ({ arguments: [, options] }) =>
  options !== undefined &&
  ts.isObjectLiteralExpression(options) &&
  options.properties.some(({ name }) => name?.getText() === 'signal');

/** The objects a function gives: its body where that is one, or what it returns, and not what a function in it does. */
function givenBy(made) {
  if (!ts.isArrowFunction(made) && !ts.isFunctionExpression(made)) return [];
  if (!ts.isBlock(made.body)) return [bare(made.body)];
  const own = (node) => {
    if (ts.isFunctionLike(node)) return [];
    const below = [];
    ts.forEachChild(node, (child) => void below.push(...own(child)));
    return ts.isReturnStatement(node) && node.expression
      ? [bare(node.expression), ...below]
      : below;
  };
  return own(made.body);
}

/** The name a schema begins with, as `priceSchema` in `priceSchema.nullable()`. */
function rootOf(schema) {
  let node = bare(schema);
  while (calledIn(node).on) node = bare(calledIn(node).on);
  return ts.isIdentifier(node) ? node.text : undefined;
}

/** That each member of the client but its close is a method whose output a schema of schema.ts reads. */
function requireMethods(ctx, file, client) {
  const how =
    'A client is an object of its methods, each written as `name: method({ output, run })`, and its close.';
  const given = client.init ? givenBy(bare(client.init)) : [];
  if (given.length === 0 || !given.every(ts.isObjectLiteralExpression))
    return report(ctx, client.node, 'client-method', how);
  const schemas = importsOf(file)
    .filter(({ from }) => from === './schema.ts')
    .flatMap(({ node }) => [
      ...(node.importClause?.namedBindings?.elements ?? []),
    ])
    .map((each) => each.name.text);
  for (const member of given.flatMap(({ properties }) => [...properties])) {
    if (member.name?.getText() === 'close') continue;
    const made =
      ts.isPropertyAssignment(member) && calledIn(member.initializer);
    const [said] = made?.given ?? [];
    if (made?.by !== 'method' || !said || !ts.isObjectLiteralExpression(said)) {
      report(ctx, member, 'client-method', how);
      continue;
    }
    const output = said.properties.find(
      (each) => each.name?.getText() === 'output',
    );
    const schema =
      output && ts.isPropertyAssignment(output) && output.initializer;
    if (!schema || !schemas.includes(rootOf(schema)))
      report(
        ctx,
        output ?? member,
        'client-method',
        'Its output is read by a schema of its schema.ts: `output: answerSchema`.',
      );
  }
}

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  const client = requireOneExport(ctx, file, nameOf(ctx.captures));
  if (client) requireMethods(ctx, file, client);
  requireImports(
    ctx,
    file,
    {
      values: ['./schema.ts', 'src/lib/clients/method.ts'],
      types: ['./types.ts'],
    },
    'A client is of its service alone.',
  );
  for (const node of nodesIn(file))
    if (isFetch(node) && !hasSignal(node))
      report(
        ctx,
        node,
        'timeout',
        'Give it a signal, AbortSignal.timeout(...): a service that does not answer holds whoever asks.',
      );
}

export const template = createTemplate(({ captures }) => {
  const name = nameOf(captures);
  const type = `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
  return `import { method } from '#src/lib/clients/method.ts';
import { answerSchema } from './schema.ts';
import type { ${type} } from './types.ts';

/** TODO: what it is, and how long an answer is waited for. */
export const ${name} = ({
  url,
  timeoutMs,
}: {
  readonly url: string;
  readonly timeoutMs: number;
}): ${type} => ({
  ask: method({
    output: answerSchema,
    run: async () => {
      const signal = AbortSignal.timeout(timeoutMs);
      const response = await fetch(new URL('/TODO', url), { signal });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(\`The answer is a \${String(response.status)}.\`);
      }
      return response.json();
    },
  }),
  close: () => Promise.resolve(),
});
`;
});
